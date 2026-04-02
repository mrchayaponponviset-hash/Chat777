// Configure your Firebase project here
const firebaseConfig = {
  apiKey: "AIzaSyCVdcnAhFk8nU6a_yIyNGIjBhzqgn_z_Qs",
  authDomain: "webe-d7c15.firebaseapp.com",
  projectId: "webe-d7c15",
  storageBucket: "webe-d7c15.firebasestorage.app",
  messagingSenderId: "350342186536",
  appId: "1:350342186536:web:f5dfb8fd6b6c24f41c971d",
  measurementId: "G-LPV2LRTQKZ"
};

// Initialize Firebase
let auth;
let provider;
try {
    firebase.initializeApp(firebaseConfig);
    auth = firebase.auth();
    provider = new firebase.auth.GoogleAuthProvider();
} catch (e) {
    console.warn("Firebase not configured correctly. Using mock auth for demonstration.");
}

// Global State
let currentUser = null;
let currentChatId = null;
let chatHistory = JSON.parse(localStorage.getItem('chatHistory') || '[]');
let isStreaming = false;
let abortController = null;

// DOM Elements
const loginOverlay = document.getElementById('login-overlay');
const appContainer = document.getElementById('app-container');
const loginBtn = document.getElementById('google-login-btn');
const logoutBtn = document.getElementById('logout-btn');
const userAvatar = document.getElementById('user-avatar');
const userName = document.getElementById('user-name');

const modelSelector = document.getElementById('model-selector');
const apiKeyContainer = document.getElementById('api-key-container');
const userApiKeyInput = document.getElementById('user-api-key');

const chatMessages = document.getElementById('chat-messages');
const chatInput = document.getElementById('chat-input');
const sendBtn = document.getElementById('send-btn');
const sendIcon = document.getElementById('send-icon');
const newChatBtn = document.getElementById('new-chat-btn');
const chatHistoryDiv = document.getElementById('chat-history');
const welcomeScreen = document.getElementById('welcome-screen');

// Authentication Listeners
if (auth) {
    auth.onAuthStateChanged(user => {
        if (user) {
            handleLogin(user);
        } else {
            handleLogout();
        }
    });

    loginBtn.addEventListener('click', () => {
        auth.signInWithPopup(provider).catch(error => {
            console.error("Error during login", error);
            alert("Login Failed: " + error.message);
        });
    });

    logoutBtn.addEventListener('click', () => {
        auth.signOut();
    });
} else {
    // Mock Auth for demo
    loginBtn.addEventListener('click', () => {
        handleLogin({ displayName: "Demo User", photoURL: "https://upload.wikimedia.org/wikipedia/commons/0/04/ChatGPT_logo.svg" });
    });
    logoutBtn.addEventListener('click', handleLogout);
}

function handleLogin(user) {
    currentUser = user;
    userName.textContent = user.displayName;
    if (user.photoURL) {
        userAvatar.src = user.photoURL;
        userAvatar.classList.remove('hidden');
    }
    
    loginOverlay.classList.add('hidden');
    appContainer.classList.remove('hidden');
    
    renderChatHistory();
    startNewChat();
}

function handleLogout() {
    currentUser = null;
    loginOverlay.classList.remove('hidden');
    appContainer.classList.add('hidden');
}

// UI Setup
const BACKEND_URL = "http://localhost:5000/chat";

modelSelector.addEventListener('change', (e) => {
    if (e.target.value === "1") {
        apiKeyContainer.classList.add('hidden');
    } else {
        apiKeyContainer.classList.remove('hidden');
    }
});

chatInput.addEventListener('input', () => {
    chatInput.style.height = 'auto';
    chatInput.style.height = Math.min(chatInput.scrollHeight, 200) + 'px';
    if (chatInput.value.trim() !== '') {
        sendBtn.disabled = false;
        sendBtn.classList.add('active');
    } else {
        sendBtn.disabled = true;
        sendBtn.classList.remove('active');
    }
});

chatInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        if (!sendBtn.disabled && !isStreaming) {
            sendMessage();
        }
    }
});

sendBtn.addEventListener('click', () => {
    if (isStreaming) {
        stopStreaming();
    } else {
        sendMessage();
    }
});

newChatBtn.addEventListener('click', startNewChat);

function startNewChat() {
    currentChatId = Date.now().toString();
    const newChat = { id: currentChatId, title: "New Chat", messages: [] };
    chatHistory.unshift(newChat);
    saveHistory();
    renderChatHistory();
    
    chatMessages.innerHTML = '';
    welcomeScreen.style.display = 'flex';
}

function saveHistory() {
    localStorage.setItem('chatHistory', JSON.stringify(chatHistory));
}

function renderChatHistory() {
    chatHistoryDiv.innerHTML = '';
    chatHistory.forEach(chat => {
        if(chat.messages.length === 0 && chat.id !== currentChatId) return; // Hide empty old chats
        
        const div = document.createElement('div');
        div.className = `chat-item ${chat.id === currentChatId ? 'active' : ''}`;
        div.textContent = chat.title;
        div.addEventListener('click', () => loadChat(chat.id));
        chatHistoryDiv.appendChild(div);
    });
}

function loadChat(id) {
    if (isStreaming) stopStreaming();
    
    currentChatId = id;
    const chat = chatHistory.find(c => c.id === id);
    chatMessages.innerHTML = '';
    
    if (chat.messages.length === 0) {
        welcomeScreen.style.display = 'flex';
    } else {
        welcomeScreen.style.display = 'none';
        chat.messages.forEach(msg => {
            appendMessageUI(msg.role, msg.content, false);
        });
    }
    renderChatHistory();
}

function getModelName() {
    const val = modelSelector.value;
    if (val === "2") return "step-3.5-flash"; // Placeholder, needs actual ID
    if (val === "3") return "qwen3.6-plus-preview"; // Placeholder, needs actual ID
    return "openai/gpt-3.5-turbo"; // Default free
}

async function sendMessage() {
    const text = chatInput.value.trim();
    if (!text) return;
    
    if (modelSelector.value !== "1" && userApiKeyInput.value.trim() === "") {
        alert("กรุณาใส่ API Key ของตัวเองสำหรับโมเดลนี้ที่มุมขวาบนก่อนครับ");
        return;
    }
    
    welcomeScreen.style.display = 'none';
    
    // Switch to STOP button
    isStreaming = true;
    sendIcon.className = "fa-solid fa-square";
    sendBtn.classList.add('stop');
    sendBtn.classList.add('active');
    sendBtn.disabled = false;
    
    chatInput.value = '';
    chatInput.style.height = 'auto';
    
    const chat = chatHistory.find(c => c.id === currentChatId);
    if (chat.messages.length === 0) {
        chat.title = text.substring(0, 30) + (text.length > 30 ? '...' : '');
        renderChatHistory();
    }
    
    chat.messages.push({ role: 'user', content: text });
    appendMessageUI('user', text, true);
    saveHistory();
    
    // Create AI bubble
    const aiMessageIndex = chat.messages.length;
    chat.messages.push({ role: 'assistant', content: '' });
    const aiUiContainer = appendMessageUI('assistant', '', false);
    
    // Prepare API Call
    abortController = new AbortController();
    const model = getModelName();
    const apiKey = userApiKeyInput.value.trim();
    
    try {
        const response = await fetch(BACKEND_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                model: model,
                messages: chat.messages.slice(0, -1), // Everything except the empty AI message
                apiKey: apiKey
            }),
            signal: abortController.signal
        });
        
        if (!response.ok) throw new Error("API Request Failed");
        
        const reader = response.body.getReader();
        const decoder = new TextDecoder("utf-8");
        let done = false;
        let aiFullText = "";
        let buffer = "";
        
        while (!done) {
            const { value, done: doneReading } = await reader.read();
            done = doneReading;
            
            if (value) {
                buffer += decoder.decode(value, { stream: true });
                const lines = buffer.split('\n');
                
                // Keep the last segment in the buffer because it might be an incomplete line
                buffer = lines.pop(); 
                
                for (let line of lines) {
                    if (line.startsWith("data: ") && line.trim() !== "data: [DONE]") {
                        try {
                            const data = JSON.parse(line.substring(6));
                            if (data.error) {
                                aiFullText += `\n**Error:** ${data.error.message || data.error}`;
                            } else {
                                const content = data.choices?.[0]?.delta?.content;
                                if (content) {
                                    aiFullText += content;
                                }
                            }
                        } catch(err) {
                            // If JSON is malformed, simply ignore this line without crashing the app
                            console.warn("Skipped malformed chunk:", line);
                        }
                    }
                }
                
                chat.messages[aiMessageIndex].content = aiFullText;
                renderMarkdown(aiFullText, aiUiContainer);
                uiScrollToBottom();
            }
        }
        
    } catch (e) {
        if (e.name === 'AbortError') {
            console.log('Stream stopped by user');
        } else {
            console.error(e);
            chat.messages[aiMessageIndex].content += "\n**Network/API Error occurred.**";
            renderMarkdown(chat.messages[aiMessageIndex].content, aiUiContainer);
        }
    } finally {
        isStreaming = false;
        saveHistory();
        resetSendButton();
    }
}

function stopStreaming() {
    if (abortController) {
        abortController.abort();
    }
    isStreaming = false;
    resetSendButton();
}

function resetSendButton() {
    sendIcon.className = "fa-solid fa-arrow-up";
    sendBtn.classList.remove('stop');
    if (chatInput.value.trim() === '') {
        sendBtn.disabled = true;
        sendBtn.classList.remove('active');
    }
}

function appendMessageUI(role, content, isFormattingRaw) {
    const row = document.createElement('div');
    row.className = `message-row ${role}`;
    
    const bubble = document.createElement('div');
    bubble.className = "message-bubble message-content";
    
    if (role === 'user') {
        bubble.textContent = content;
    } else {
        renderMarkdown(content, bubble);
    }
    
    row.appendChild(bubble);
    chatMessages.appendChild(row);
    uiScrollToBottom();
    
    return bubble;
}

function renderMarkdown(text, element) {
    if(!text) {
        element.innerHTML = '<span class="typing-indicator">...</span>';
        return;
    }
    // Parse Markdown
    const rawHtml = marked.parse(text);
    // Sanitize HTML
    const cleanHtml = DOMPurify.sanitize(rawHtml);
    element.innerHTML = cleanHtml;
    // Render Math Equations using KaTeX
    if (window.renderMathInElement) {
        renderMathInElement(element, {
            delimiters: [
                {left: '$$', right: '$$', display: true},
                {left: '$', right: '$', display: false},
                {left: '\\(', right: '\\)', display: false},
                {left: '\\[', right: '\\]', display: true}
            ],
            throwOnError: false
        });
    }
}

function uiScrollToBottom() {
    const scrollingElement = chatMessages.parentElement;
    scrollingElement.scrollTop = scrollingElement.scrollHeight;
}
