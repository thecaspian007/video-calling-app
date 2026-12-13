const divSelectRoom = document.getElementById("selectRoom");
const divConsultingRoom = document.getElementById("consultingRoom");
const joinForm = document.getElementById("joinForm");
const inputRoomNumber = document.getElementById("roomNumber");
const lobbyError = document.getElementById("lobbyError");
const roomBadge = document.getElementById("roomBadge");
const callStatus = document.getElementById("callStatus");
const localVideo = document.getElementById("localVideo");
const remoteVideo = document.getElementById("remoteVideo");
const toggleAudioBtn = document.getElementById("toggleAudio");
const toggleVideoBtn = document.getElementById("toggleVideo");
const toggleChatBtn = document.getElementById("toggleChat");
const leaveRoomBtn = document.getElementById("leaveRoom");
const chatbox = document.getElementById("chatbox");
const chatlog = document.getElementById("chatlog");
const chatForm = document.getElementById("chatForm");
const userInput = document.getElementById("userInput");

const rtcConfig = {
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
  ],
};

const streamConstraints = {
  audio: true,
  video: true,
};

const socket = io();
let roomNumber = "";
let localStream = null;
let rtcPeerConnection = null;
let isCaller = false;

function enterCallView(room) {
  lobbyError.textContent = "";
  roomBadge.textContent = `Room: ${room}`;
  divSelectRoom.classList.add("hidden");
  divConsultingRoom.classList.remove("hidden");
}

function appendChatMessage(sender, text) {
  const row = document.createElement("div");
  row.className = "chat-msg";
  const label = document.createElement("strong");
  label.textContent = `${sender}: `;
  const body = document.createElement("span");
  body.textContent = text;
  row.appendChild(label);
  row.appendChild(body);
  chatlog.appendChild(row);
  chatlog.scrollTop = chatlog.scrollHeight;
}

function createPeerConnection() {
  const peer = new RTCPeerConnection(rtcConfig);
  peer.onicecandidate = (event) => {
    if (!event.candidate) return;
    socket.emit("candidate", {
      label: event.candidate.sdpMLineIndex,
      id: event.candidate.sdpMid,
      candidate: event.candidate.candidate,
      room: roomNumber,
    });
  };
  peer.ontrack = (event) => {
    remoteVideo.srcObject = event.streams[0];
    callStatus.textContent = "Connected";
  };
  if (localStream) {
    localStream.getTracks().forEach((track) => {
      peer.addTrack(track, localStream);
    });
  }
  return peer;
}

function resetSession() {
  if (rtcPeerConnection) {
    rtcPeerConnection.close();
    rtcPeerConnection = null;
  }
  if (localStream) {
    localStream.getTracks().forEach((track) => track.stop());
    localStream = null;
  }
  localVideo.srcObject = null;
  remoteVideo.srcObject = null;
  isCaller = false;
  roomNumber = "";
  callStatus.textContent = "Waiting for peer...";
  divConsultingRoom.classList.add("hidden");
  divSelectRoom.classList.remove("hidden");
}

joinForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const value = inputRoomNumber.value.trim();
  if (!value) {
    lobbyError.textContent = "Please enter a room name.";
    return;
  }
  roomNumber = value;
  socket.emit("create or join", roomNumber);
});

socket.on("created", async (room) => {
  enterCallView(room);
  try {
    localStream = await navigator.mediaDevices.getUserMedia(streamConstraints);
    localVideo.srcObject = localStream;
    isCaller = true;
    callStatus.textContent = "Waiting for peer to join...";
  } catch (err) {
    callStatus.textContent = "Camera or microphone access denied.";
    console.error("Media error:", err);
  }
});

socket.on("joined", async (room) => {
  enterCallView(room);
  try {
    localStream = await navigator.mediaDevices.getUserMedia(streamConstraints);
    localVideo.srcObject = localStream;
    socket.emit("ready", roomNumber);
    callStatus.textContent = "Connecting to peer...";
  } catch (err) {
    callStatus.textContent = "Camera or microphone access denied.";
    console.error("Media error:", err);
  }
});

socket.on("full", (room) => {
  lobbyError.textContent = `Room "${room}" already has two participants.`;
});

socket.on("error_message", (msg) => {
  lobbyError.textContent = msg;
});

socket.on("ready", async () => {
  if (!isCaller) return;
  try {
    rtcPeerConnection = createPeerConnection();
    const offer = await rtcPeerConnection.createOffer();
    await rtcPeerConnection.setLocalDescription(offer);
    socket.emit("offer", { sdp: offer, room: roomNumber });
  } catch (err) {
    console.error("Offer error:", err);
  }
});

socket.on("offer", async (sdp) => {
  if (isCaller) return;
  try {
    rtcPeerConnection = createPeerConnection();
    await rtcPeerConnection.setRemoteDescription(new RTCSessionDescription(sdp));
    const answer = await rtcPeerConnection.createAnswer();
    await rtcPeerConnection.setLocalDescription(answer);
    socket.emit("answer", { sdp: answer, room: roomNumber });
  } catch (err) {
    console.error("Answer error:", err);
  }
});

socket.on("answer", async (sdp) => {
  if (!rtcPeerConnection) return;
  try {
    await rtcPeerConnection.setRemoteDescription(new RTCSessionDescription(sdp));
  } catch (err) {
    console.error("Remote description error:", err);
  }
});

socket.on("candidate", async (event) => {
  if (!rtcPeerConnection) return;
  try {
    await rtcPeerConnection.addIceCandidate(
      new RTCIceCandidate({
        sdpMLineIndex: event.label,
        sdpMid: event.id,
        candidate: event.candidate,
      })
    );
  } catch (err) {
    console.error("ICE candidate error:", err);
  }
});

socket.on("peer_left", () => {
  remoteVideo.srcObject = null;
  if (rtcPeerConnection) {
    rtcPeerConnection.close();
    rtcPeerConnection = null;
  }
  callStatus.textContent = "Peer left the room.";
});

socket.on("chat_message", (payload) => {
  if (payload && payload.message) {
    appendChatMessage("Peer", payload.message);
  }
});

chatForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const message = userInput.value.trim();
  if (!message || !roomNumber) return;
  appendChatMessage("You", message);
  socket.emit("chat_message", { room: roomNumber, message });
  userInput.value = "";
});

toggleAudioBtn.addEventListener("click", () => {
  if (!localStream) return;
  const track = localStream.getAudioTracks()[0];
  if (!track) return;
  track.enabled = !track.enabled;
  toggleAudioBtn.textContent = track.enabled ? "Mute" : "Unmute";
});

toggleVideoBtn.addEventListener("click", () => {
  if (!localStream) return;
  const track = localStream.getVideoTracks()[0];
  if (!track) return;
  track.enabled = !track.enabled;
  toggleVideoBtn.textContent = track.enabled ? "Hide Video" : "Show Video";
});

toggleChatBtn.addEventListener("click", () => {
  chatbox.classList.toggle("hidden");
});

leaveRoomBtn.addEventListener("click", () => {
  socket.emit("leave", roomNumber);
  resetSession();
});
