// المتغيرات العامة
let currentUser = null;
let currentRoom = null;
let isHost = false;
let localStream = null;
let peerConnections = {};
let socket = null;
let localIP = '';

// إعدادات WebRTC
const rtcConfig = {
    iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' }
    ]
};

// DOM Elements
const elements = {
    welcomeScreen: document.getElementById('welcome-screen'),
    createRoomScreen: document.getElementById('create-room-screen'),
    joinRoomScreen: document.getElementById('join-room-screen'),
    roomScreen: document.getElementById('room-screen'),
    usernameModal: document.getElementById('username-modal'),
    notification: document.getElementById('notification'),
    notificationText: document.getElementById('notification-text'),
    localIPElement: document.getElementById('local-ip'),
    roomTitle: document.getElementById('room-title'),
    participantsCount: document.getElementById('participants-count'),
    participantsList: document.getElementById('participants-list'),
    chatMessages: document.getElementById('chat-messages'),
    messageInput: document.getElementById('message-input'),
    muteBtn: document.getElementById('mute-btn'),
    speakerBtn: document.getElementById('speaker-btn')
};

// تهيئة التطبيق
document.addEventListener('DOMContentLoaded', function() {
    initializeApp();
    setupEventListeners();
    getLocalIP();
});

// تهيئة التطبيق
function initializeApp() {
    // إخفاء جميع الشاشات ما عدا شاشة البداية
    showScreen('welcome-screen');
    
    // إضافة رسالة ترحيب
    addSystemMessage('مرحباً بك في تطبيق الدردشة الصوتية المحلية! 🎤');
}

// إعداد مستمعي الأحداث
function setupEventListeners() {
    // أزرار شاشة البداية
    document.getElementById('create-room-btn').addEventListener('click', () => {
        showScreen('create-room-screen');
    });
    
    document.getElementById('join-room-btn').addEventListener('click', () => {
        showScreen('join-room-screen');
        refreshRooms();
    });
    
    // نموذج إنشاء الغرفة
    document.getElementById('create-room-submit').addEventListener('click', createRoom);
    
    // تحديث الغرف
    document.getElementById('refresh-rooms').addEventListener('click', refreshRooms);
    
    // إرسال الرسائل
    document.getElementById('send-message').addEventListener('click', sendMessage);
    document.getElementById('message-input').addEventListener('keypress', (e) => {
        if (e.key === 'Enter') sendMessage();
    });
    
    // أزرار التحكم الصوتي
    document.getElementById('mute-btn').addEventListener('click', toggleMute);
    document.getElementById('speaker-btn').addEventListener('click', toggleSpeaker);
    
    // مغادرة الغرفة
    document.getElementById('leave-room').addEventListener('click', leaveRoom);
    
    // نافذة اسم المستخدم
    document.getElementById('confirm-username').addEventListener('click', confirmUsername);
    document.getElementById('cancel-username').addEventListener('click', () => {
        hideModal('username-modal');
        showScreen('join-room-screen');
    });
    
    // إغلاق التنبيهات
    document.querySelector('.notification-close').addEventListener('click', hideNotification);
}

// الحصول على IP المحلي
async function getLocalIP() {
    try {
        // محاولة الحصول على IP من WebRTC
        const pc = new RTCPeerConnection();
        pc.createDataChannel('');
        pc.createOffer().then(offer => pc.setLocalDescription(offer));
        
        pc.onicecandidate = (event) => {
            if (event.candidate) {
                const ip = event.candidate.candidate.split(' ')[4];
                if (ip && ip.match(/^(\d{1,3}\.){3}\d{1,3}$/)) {
                    localIP = ip;
                    elements.localIPElement.textContent = `IP المحلي: ${localIP}`;
                    pc.close();
                }
            }
        };
        
        // إذا فشل WebRTC، استخدم IP افتراضي
        setTimeout(() => {
            if (!localIP) {
                localIP = '192.168.1.100';
                elements.localIPElement.textContent = `IP المحلي: ${localIP} (افتراضي)`;
            }
        }, 3000);
        
    } catch (error) {
        console.error('خطأ في الحصول على IP:', error);
        localIP = '192.168.1.100';
        elements.localIPElement.textContent = `IP المحلي: ${localIP} (افتراضي)`;
    }
}

// إظهار شاشة معينة
function showScreen(screenId) {
    // إخفاء جميع الشاشات
    document.querySelectorAll('.screen').forEach(screen => {
        screen.classList.remove('active');
    });
    
    // إظهار الشاشة المطلوبة
    document.getElementById(screenId).classList.add('active');
}

// إظهار/إخفاء النافذة المنبثقة
function showModal(modalId) {
    document.getElementById(modalId).classList.add('active');
}

function hideModal(modalId) {
    document.getElementById(modalId).classList.remove('active');
}

// إنشاء غرفة جديدة
async function createRoom() {
    const roomName = document.getElementById('room-name').value.trim();
    const hostName = document.getElementById('host-name').value.trim();
    
    if (!roomName || !hostName) {
        showNotification('يرجى ملء جميع الحقول المطلوبة', 'error');
        return;
    }
    
    try {
        // الحصول على إذن المايكروفون
        localStream = await navigator.mediaDevices.getUserMedia({ 
            audio: true, 
            video: false 
        });
        
        // إنشاء اتصال WebSocket
        await connectWebSocket();
        
        // إنشاء الغرفة
        currentUser = {
            id: generateId(),
            name: hostName,
            isHost: true
        };
        
        currentRoom = {
            id: generateId(),
            name: roomName,
            host: currentUser.id,
            participants: [currentUser]
        };
        
        isHost = true;
        
        // إرسال إنشاء الغرفة
        socket.emit('create-room', currentRoom);
        
        // الانتقال لشاشة الغرفة
        showScreen('room-screen');
        elements.roomTitle.textContent = roomName;
        
        // إضافة رسالة ترحيب
        addSystemMessage(`تم إنشاء الغرفة "${roomName}" بنجاح! 🎉`);
        
        // تحديث قائمة المشاركين
        updateParticipantsList();
        
    } catch (error) {
        console.error('خطأ في إنشاء الغرفة:', error);
        showNotification('خطأ في الوصول للمايكروفون. تأكد من منح الإذن.', 'error');
    }
}

// الانضمام لغرفة
function joinRoom(room) {
    showModal('username-modal');
    currentRoom = room;
}

// تأكيد اسم المستخدم
async function confirmUsername() {
    const guestName = document.getElementById('guest-name').value.trim();
    
    if (!guestName) {
        showNotification('يرجى إدخال اسمك', 'error');
        return;
    }
    
    try {
        // الحصول على إذن المايكروفون
        localStream = await navigator.mediaDevices.getUserMedia({ 
            audio: true, 
            video: false 
        });
        
        // إنشاء اتصال WebSocket
        await connectWebSocket();
        
        // إنشاء المستخدم
        currentUser = {
            id: generateId(),
            name: guestName,
            isHost: false
        };
        
        // الانضمام للغرفة
        socket.emit('join-room', {
            roomId: currentRoom.id,
            user: currentUser
        });
        
        hideModal('username-modal');
        showScreen('room-screen');
        elements.roomTitle.textContent = currentRoom.name;
        
        // إضافة رسالة ترحيب
        addSystemMessage(`انضممت للغرفة "${currentRoom.name}" بنجاح! 🎉`);
        
    } catch (error) {
        console.error('خطأ في الانضمام للغرفة:', error);
        showNotification('خطأ في الوصول للمايكروفون. تأكد من منح الإذن.', 'error');
    }
}

// الاتصال بـ WebSocket
async function connectWebSocket() {
    return new Promise((resolve, reject) => {
        try {
            // استخدام IP المضيف المحلي
            const wsUrl = `ws://${localIP}:3000`;
            socket = new WebSocket(wsUrl);
            
            socket.onopen = () => {
                console.log('تم الاتصال بـ WebSocket');
                resolve();
            };
            
            socket.onmessage = handleWebSocketMessage;
            
            socket.onerror = (error) => {
                console.error('خطأ في WebSocket:', error);
                reject(error);
            };
            
            socket.onclose = () => {
                console.log('تم إغلاق اتصال WebSocket');
                if (currentRoom) {
                    showNotification('انقطع الاتصال بالخادم', 'error');
                }
            };
            
        } catch (error) {
            reject(error);
        }
    });
}

// معالجة رسائل WebSocket
function handleWebSocketMessage(event) {
    try {
        const data = JSON.parse(event.data);
        
        switch (data.type) {
            case 'room-created':
                handleRoomCreated(data);
                break;
            case 'user-joined':
                handleUserJoined(data);
                break;
            case 'user-left':
                handleUserLeft(data);
                break;
            case 'room-closed':
                handleRoomClosed(data);
                break;
            case 'ice-candidate':
                handleIceCandidate(data);
                break;
            case 'offer':
                handleOffer(data);
                break;
            case 'answer':
                handleAnswer(data);
                break;
            case 'rooms-list':
                updateRoomsList(data.rooms);
                break;
        }
    } catch (error) {
        console.error('خطأ في معالجة رسالة WebSocket:', error);
    }
}

// معالجة إنشاء الغرفة
function handleRoomCreated(data) {
    if (data.success) {
        addSystemMessage('تم إنشاء الغرفة بنجاح! 🎉');
    } else {
        showNotification('فشل في إنشاء الغرفة', 'error');
    }
}

// معالجة انضمام مستخدم
function handleUserJoined(data) {
    const { user } = data;
    
    // إضافة المستخدم لقائمة المشاركين
    if (!currentRoom.participants.find(p => p.id === user.id)) {
        currentRoom.participants.push(user);
        updateParticipantsList();
        
        // إنشاء اتصال WebRTC مع المستخدم الجديد
        if (isHost) {
            createPeerConnection(user.id);
        }
        
        addSystemMessage(`انضم ${user.name} للغرفة 👋`);
    }
}

// معالجة مغادرة مستخدم
function handleUserLeft(data) {
    const { userId } = data;
    
    // إزالة المستخدم من قائمة المشاركين
    currentRoom.participants = currentRoom.participants.filter(p => p.id !== userId);
    updateParticipantsList();
    
    // إغلاق اتصال WebRTC
    if (peerConnections[userId]) {
        peerConnections[userId].close();
        delete peerConnections[userId];
    }
    
    const user = currentRoom.participants.find(p => p.id === userId);
    if (user) {
        addSystemMessage(`غادر ${user.name} الغرفة 👋`);
    }
}

// معالجة إغلاق الغرفة
function handleRoomClosed(data) {
    addSystemMessage('تم إغلاق الغرفة من قبل المضيف 🚪');
    leaveRoom();
}

// إنشاء اتصال WebRTC
function createPeerConnection(peerId) {
    const pc = new RTCPeerConnection(rtcConfig);
    peerConnections[peerId] = pc;
    
    // إضافة المسار المحلي
    localStream.getTracks().forEach(track => {
        pc.addTrack(track, localStream);
    });
    
    // معالجة المرشحين ICE
    pc.onicecandidate = (event) => {
        if (event.candidate) {
            socket.emit('ice-candidate', {
                to: peerId,
                candidate: event.candidate
            });
        }
    };
    
    // معالجة المسارات الواردة
    pc.ontrack = (event) => {
        const audioElement = document.createElement('audio');
        audioElement.srcObject = event.streams[0];
        audioElement.autoplay = true;
        audioElement.id = `audio-${peerId}`;
        document.body.appendChild(audioElement);
    };
    
    return pc;
}

// معالجة مرشح ICE
function handleIceCandidate(data) {
    const { from, candidate } = data;
    
    if (peerConnections[from]) {
        peerConnections[from].addIceCandidate(candidate);
    }
}

// معالجة العرض
async function handleOffer(data) {
    const { from, offer } = data;
    
    const pc = createPeerConnection(from);
    
    try {
        await pc.setRemoteDescription(offer);
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        
        socket.emit('answer', {
            to: from,
            answer: answer
        });
    } catch (error) {
        console.error('خطأ في معالجة العرض:', error);
    }
}

// معالجة الإجابة
function handleAnswer(data) {
    const { from, answer } = data;
    
    if (peerConnections[from]) {
        peerConnections[from].setRemoteDescription(answer);
    }
}

// تحديث قائمة الغرف
function updateRoomsList(rooms) {
    const roomsList = document.getElementById('rooms-list');
    
    if (rooms.length === 0) {
        roomsList.innerHTML = `
            <div class="no-rooms">
                <i class="fas fa-info-circle"></i>
                <p>لا توجد غرف متاحة حالياً</p>
                <p>قم بإنشاء غرفة جديدة أو انتظر حتى يتم إنشاء واحدة</p>
            </div>
        `;
        return;
    }
    
    roomsList.innerHTML = rooms.map(room => `
        <div class="room-item" onclick="joinRoom('${room.id}')">
            <div class="room-name">${room.name}</div>
            <div class="room-info">
                <span class="host-badge">[HOST]</span>
                المضيف: ${room.hostName}
                <span class="participants-count">(${room.participantsCount} عضو)</span>
            </div>
        </div>
    `).join('');
}

// تحديث قائمة المشاركين
function updateParticipantsList() {
    if (!currentRoom) return;
    
    elements.participantsCount.textContent = currentRoom.participants.length;
    
    elements.participantsList.innerHTML = currentRoom.participants.map(participant => `
        <div class="participant-item">
            <div class="participant-info">
                <span class="participant-name">${participant.name}</span>
                ${participant.isHost ? '<span class="participant-host">[HOST]</span>' : ''}
            </div>
            <div class="audio-status ${participant.muted ? 'muted' : 'unmuted'}" 
                 onclick="toggleParticipantMute('${participant.id}')">
                ${participant.muted ? '🔇' : '🎤'}
            </div>
        </div>
    `).join('');
}

// تبديل حالة المايك
function toggleMute() {
    if (!localStream) return;
    
    const audioTrack = localStream.getAudioTracks()[0];
    if (audioTrack) {
        audioTrack.enabled = !audioTrack.enabled;
        
        const muteBtn = document.getElementById('mute-btn');
        if (audioTrack.enabled) {
            muteBtn.classList.add('active');
            muteBtn.innerHTML = '<i class="fas fa-microphone"></i><span>إيقاف المايك</span>';
        } else {
            muteBtn.classList.remove('active');
            muteBtn.innerHTML = '<i class="fas fa-microphone-slash"></i><span>تشغيل المايك</span>';
        }
        
        // إرسال حالة المايك للآخرين
        if (socket) {
            socket.emit('audio-status', {
                roomId: currentRoom.id,
                muted: !audioTrack.enabled
            });
        }
    }
}

// تبديل حالة السماعة
function toggleSpeaker() {
    const speakerBtn = document.getElementById('speaker-btn');
    
    if (speakerBtn.classList.contains('active')) {
        speakerBtn.classList.remove('active');
        speakerBtn.innerHTML = '<i class="fas fa-volume-mute"></i><span>إيقاف الصوت</span>';
        // إيقاف جميع الأصوات
        document.querySelectorAll('audio').forEach(audio => {
            audio.muted = true;
        });
    } else {
        speakerBtn.classList.add('active');
        speakerBtn.innerHTML = '<i class="fas fa-volume-up"></i><span>تشغيل الصوت</span>';
        // تشغيل جميع الأصوات
        document.querySelectorAll('audio').forEach(audio => {
            audio.muted = false;
        });
    }
}

// تبديل حالة مايك المشارك
function toggleParticipantMute(participantId) {
    const participant = currentRoom.participants.find(p => p.id === participantId);
    if (participant) {
        participant.muted = !participant.muted;
        updateParticipantsList();
    }
}

// إرسال رسالة
function sendMessage() {
    const messageText = elements.messageInput.value.trim();
    if (!messageText || !currentRoom) return;
    
    // إضافة الرسالة للدردشة
    addUserMessage(currentUser.name, messageText);
    
    // إرسال الرسالة للآخرين
    if (socket) {
        socket.emit('chat-message', {
            roomId: currentRoom.id,
            sender: currentUser.name,
            message: messageText
        });
    }
    
    // مسح حقل الإدخال
    elements.messageInput.value = '';
}

// إضافة رسالة نظام
function addSystemMessage(message) {
    const messageElement = document.createElement('div');
    messageElement.className = 'chat-message system';
    messageElement.innerHTML = `
        <div class="message-text">${message}</div>
    `;
    
    elements.chatMessages.appendChild(messageElement);
    elements.chatMessages.scrollTop = elements.chatMessages.scrollHeight;
}

// إضافة رسالة مستخدم
function addUserMessage(sender, message) {
    const messageElement = document.createElement('div');
    messageElement.className = 'chat-message user';
    messageElement.innerHTML = `
        <div class="message-sender">${sender}</div>
        <div class="message-text">${message}</div>
    `;
    
    elements.chatMessages.appendChild(messageElement);
    elements.chatMessages.scrollTop = elements.chatMessages.scrollHeight;
}

// تحديث الغرف
function refreshRooms() {
    if (socket && socket.readyState === WebSocket.OPEN) {
        socket.emit('get-rooms');
    } else {
        // محاكاة تحديث الغرف (للعرض فقط)
        setTimeout(() => {
            updateRoomsList([]);
        }, 1000);
    }
}

// مغادرة الغرفة
function leaveRoom() {
    if (socket) {
        socket.emit('leave-room', {
            roomId: currentRoom.id,
            userId: currentUser.id
        });
        socket.close();
    }
    
    // إغلاق جميع اتصالات WebRTC
    Object.values(peerConnections).forEach(pc => pc.close());
    peerConnections = {};
    
    // إيقاف المسار المحلي
    if (localStream) {
        localStream.getTracks().forEach(track => track.stop());
        localStream = null;
    }
    
    // إزالة عناصر الصوت
    document.querySelectorAll('audio').forEach(audio => audio.remove());
    
    // إعادة تعيين المتغيرات
    currentUser = null;
    currentRoom = null;
    isHost = false;
    
    // العودة لشاشة البداية
    showScreen('welcome-screen');
    
    // مسح الدردشة
    elements.chatMessages.innerHTML = '';
}

// إظهار تنبيه
function showNotification(message, type = 'info') {
    elements.notificationText.textContent = message;
    elements.notification.classList.remove('hidden');
    
    // إخفاء التنبيه تلقائياً بعد 5 ثوان
    setTimeout(() => {
        hideNotification();
    }, 5000);
}

// إخفاء التنبيه
function hideNotification() {
    elements.notification.classList.add('hidden');
}

// إنشاء معرف فريد
function generateId() {
    return Math.random().toString(36).substr(2, 9);
}

// معالجة إغلاق الصفحة
window.addEventListener('beforeunload', () => {
    if (currentRoom) {
        leaveRoom();
    }
});

// معالجة الأخطاء العامة
window.addEventListener('error', (event) => {
    console.error('خطأ عام:', event.error);
    showNotification('حدث خطأ غير متوقع', 'error');
});

// معالجة رفض الوعد
window.addEventListener('unhandledrejection', (event) => {
    console.error('وعد مرفوض:', event.reason);
    showNotification('حدث خطأ في الاتصال', 'error');
});
