// --- CONFIGURATION ---
const firebaseConfig = {
    databaseURL: "https://strangerchat-1ae52-default-rtdb.firebaseio.com/"
};
firebase.initializeApp(firebaseConfig);
const db = firebase.database();

let currentRoomId = null;
let userId = "user_" + Math.floor(Math.random() * 1000000);
let isAI = false;
let chatHistory = [];

const chatBox = document.getElementById('chatBox');
const userInput = document.getElementById('userInput');
const statusText = document.getElementById('statusText');
const girlNameDisplay = document.getElementById('girlName');

// Keep references to active listeners so we can remove them cleanly
let roomChildRef = null;
let roomValueRef = null;
const waitingRef = db.ref('waiting_room');

function clearRoomListeners() {
    if (roomChildRef) {
        try { roomChildRef.off('child_added'); } catch (e) {}
        roomChildRef = null;
    }
    if (roomValueRef) {
        try { roomValueRef.off('value'); } catch (e) {}
        roomValueRef = null;
    }
}

function findMatch() {
    // Cleanup previous match/listeners
    if (currentRoomId) {
        // remove room data for previous non-AI room
        if (!isAI) {
            try { db.ref('rooms/' + currentRoomId).remove(); } catch (e) {}
        }
    }
    clearRoomListeners();
    waitingRef.child(userId).remove();

    chatBox.innerHTML = '';
    chatHistory = [];
    isAI = false;
    currentRoomId = null;
    statusText.innerText = "Searching for someone...";
    girlNameDisplay.innerText = "Stranger";

    waitingRef.once('value', snapshot => {
        const users = snapshot.val();
        let peerId = null;

        if (users) {
            peerId = Object.keys(users).find(id => id !== userId);
        }

        if (peerId) {
            // JOINER MODE
            currentRoomId = "room_" + peerId;
            waitingRef.child(peerId).remove();
            startChat(currentRoomId, "Real Human");
        } else {
            // HOSTER MODE
            waitingRef.child(userId).set({ status: "waiting" });
            waitingRef.child(userId).onDisconnect().remove();

            statusText.innerText = "Waiting for a real person...";

            const hostRoomRef = db.ref('rooms/room_' + userId);

            // Listen for join events, remove listener immediately after join
            const hostJoinHandler = (snap) => {
                if (!currentRoomId) {
                    currentRoomId = "room_" + userId;
                    try { waitingRef.child(userId).remove(); } catch (e) {}
                    try { hostRoomRef.off('child_added', hostJoinHandler); } catch (e) {}
                    startChat(currentRoomId, "Real Human");
                }
            };

            hostRoomRef.on('child_added', hostJoinHandler);

            // AI Fallback after 8 seconds
            setTimeout(() => {
                if (!currentRoomId) {
                    try { waitingRef.child(userId).remove(); } catch (e) {}
                    try { hostRoomRef.off('child_added', hostJoinHandler); } catch (e) {}
                    isAI = true;
                    const personas = ["Aanya", "Riya", "Zara"];
                    startChat("ai_" + userId, personas[Math.floor(Math.random() * 3)]);
                }
            }, 8000);
        }
    });
}

function startChat(roomId, name) {
    // Remove any previous listeners first
    clearRoomListeners();

    currentRoomId = roomId;
    girlNameDisplay.innerText = name;
    statusText.innerText = "Connected!";

    // Child added listener for new messages
    roomChildRef = db.ref('rooms/' + roomId);
    roomChildRef.on('child_added', snapshot => {
        const data = snapshot.val();
        if (data && data.sender !== userId) {
            addMessage(data.text, 'bot');
        }
    });

    // Value listener to detect room deletion (other left)
    roomValueRef = db.ref('rooms/' + roomId);
    roomValueRef.on('value', snapshot => {
        if (snapshot.val() === null && currentRoomId === roomId && !isAI) {
            addMessage("Stranger has left the chat.", 'bot');
            statusText.innerText = "Disconnected";
            clearRoomListeners();
            currentRoomId = null;
        }
    });

    if (isAI) addMessage("hey..", 'bot');
}

async function sendMessage() {
    const text = userInput.value.trim();
    if (!text || !currentRoomId) return;

    addMessage(text, 'user');
    userInput.value = '';

    if (!isAI) {
        db.ref('rooms/' + currentRoomId).push({
            sender: userId,
            text: text,
            timestamp: Date.now()
        });
    } else {
        chatHistory.push({ role: "user", content: text });
        getAIReply(text);
    }
}

async function getAIReply(text) {
    try {
        const response = await fetch('https://stranger-chat-ai.sujaykumar20192019.workers.dev/', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                message: text,
                persona: girlNameDisplay.innerText,
                history: chatHistory.slice(-6)
            })
        });
        const data = await response.json();
        addMessage(data.reply, 'bot');
        chatHistory.push({ role: "assistant", content: data.reply });
    } catch (e) {
        addMessage("net slow...", 'bot');
    }
}

function addMessage(text, side) {
    const div = document.createElement('div');
    div.className = `msg ${side}`;
    div.innerText = text;
    chatBox.appendChild(div);
    chatBox.scrollTop = chatBox.scrollHeight;
}

userInput.addEventListener("keypress", (e) => { if (e.key === "Enter") sendMessage(); });
findMatch();
