const path = require("path");
const http = require("http");
const express = require("express");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server);
const port = Number(process.env.PORT) || 5000;

app.use(express.json());
app.use(express.static(__dirname, { index: "index.html" }));

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", uptime: process.uptime() });
});

io.on("connection", (socket) => {
  socket.on("create or join", (rawRoom) => {
    const room = String(rawRoom || "").trim();
    if (!room) {
      socket.emit("error_message", "Room name is required.");
      return;
    }

    const activeRoom = io.sockets.adapter.rooms.get(room);
    const numClients = activeRoom ? activeRoom.size : 0;

    if (numClients === 0) {
      socket.join(room);
      socket.data.room = room;
      socket.emit("created", room);
    } else if (numClients === 1) {
      socket.join(room);
      socket.data.room = room;
      socket.emit("joined", room);
    } else {
      socket.emit("full", room);
    }
  });

  socket.on("ready", (room) => {
    socket.to(room).emit("ready");
  });

  socket.on("offer", (event) => {
    if (event && event.room) {
      socket.to(event.room).emit("offer", event.sdp);
    }
  });

  socket.on("answer", (event) => {
    if (event && event.room) {
      socket.to(event.room).emit("answer", event.sdp);
    }
  });

  socket.on("candidate", (event) => {
    if (event && event.room) {
      socket.to(event.room).emit("candidate", event);
    }
  });

  socket.on("chat_message", (event) => {
    if (event && event.room && event.message) {
      socket.to(event.room).emit("chat_message", {
        message: String(event.message).slice(0, 500),
      });
    }
  });

  socket.on("leave", (room) => {
    const targetRoom = room || socket.data.room;
    if (!targetRoom) return;
    socket.leave(targetRoom);
    socket.to(targetRoom).emit("peer_left");
    socket.data.room = null;
  });

  socket.on("disconnect", () => {
    if (socket.data.room) {
      socket.to(socket.data.room).emit("peer_left");
    }
  });
});

server.listen(port, () => {
  console.log(`Video calling server listening on http://localhost:${port}`);
});
