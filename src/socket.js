import { io } from "socket.io-client";

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || "http://localhost:8085";

export const socket = io(`${BACKEND_URL}/ws`, {
  withCredentials: true,
  transports: ["websocket"],
});
