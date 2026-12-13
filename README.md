# WebRTC Video Calling App

Peer-to-peer WebRTC video calling application with Socket.IO signaling, room capacity enforcement (two participants per room), audio/video toggles, and live room chat.

## Tech Stack

- Node.js & Express
- Socket.IO (signaling & room chat)
- WebRTC (`RTCPeerConnection`, STUN ICE servers)

## Run Locally

```bash
npm install
npm start
```

Open `http://localhost:5000` in two browser tabs, join the same room name, and allow camera/microphone permissions.
