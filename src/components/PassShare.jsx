import { motion } from 'framer-motion';
import { useState, useEffect, useRef, useContext } from 'react';
import { FileUp, Copy, Key, Upload, Download } from 'lucide-react';
import toast from 'react-hot-toast';
import axios from 'axios';
import SockJS from 'sockjs-client';
import Stomp from 'stompjs';
import { AuthContext } from '../AuthContext';
import config from '../config';

const PassShare = () => {
  const { user } = useContext(AuthContext);
  const [passkey, setPasskey] = useState('');
  const [joinPasskey, setJoinPasskey] = useState('');
  const [isInSession, setIsInSession] = useState(false);
  const [files, setFiles] = useState([]);
  const [isDragging, setIsDragging] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState({});
  const [downloadProgress, setDownloadProgress] = useState({});
  const fileInputRef = useRef(null);
  const stompClientRef = useRef(null);

  useEffect(() => {
    return () => {
      if (stompClientRef.current) {
        stompClientRef.current.disconnect();
      }
    };
  }, []);

  const generatePasskey = async () => {
    if (!user?.username) return toast.error('Please log in to create a session');

    setIsLoading(true);
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let result = '';
    for (let i = 0; i < 8; i++) result += chars.charAt(Math.floor(Math.random() * chars.length));
    setPasskey(result);

    try {
      await axios.post(`${config.url}/api/sessions/create`, { passkey: result, username: user.username });
      setIsInSession(true);
      toast.success(`Session created with passkey: ${result}`);
      connectWebSocket(result);
      fetchSessionFiles(result);
    } catch (error) {
      toast.error('Failed to create session: ' + (error.response?.data?.message || error.message));
      setPasskey('');
    } finally {
      setIsLoading(false);
    }
  };

  const copyPasskey = () => {
    if (passkey) {
      navigator.clipboard.writeText(passkey);
      toast.success('Passkey copied to clipboard!');
    }
  };

  const handleJoin = async () => {
    if (!user?.username) return toast.error('Please log in to join a session');
    if (!joinPasskey.trim()) return toast.error('Please enter a passkey');

    setIsLoading(true);
    try {
      await axios.post(`${config.url}/api/sessions/join`, { passkey: joinPasskey, username: user.username });
      setPasskey(joinPasskey);
      setIsInSession(true);
      toast.success('Joined session!');
      connectWebSocket(joinPasskey);
      fetchSessionFiles(joinPasskey);
    } catch (error) {
      toast.error('Failed to join session: ' + (error.response?.data?.message || error.message));
    } finally {
      setIsLoading(false);
      setJoinPasskey('');
    }
  };

  // --- FIXED WEBSOCKET CONNECTION ---
  const connectWebSocket = (passkey) => {
    if (stompClientRef.current) stompClientRef.current.disconnect();

    // Use SockJS with correct backend URL
    const socket = new SockJS(`${config.url}/ws`);
    const stompClient = Stomp.over(socket);

    stompClient.connect({}, () => {
      stompClient.subscribe(`/topic/session/${passkey}`, () => fetchSessionFiles(passkey));
    }, () => {
      // reconnect on error
      setTimeout(() => connectWebSocket(passkey), 5000);
    });

    stompClientRef.current = stompClient;
  };

  const fetchSessionFiles = async (passkey) => {
    try {
      const response = await axios.get(`${config.url}/api/sessions/files/${passkey}`);
      setFiles(response.data);
    } catch (error) {
      toast.error('Failed to fetch files: ' + (error.response?.data?.message || error.message));
    }
  };

  // The rest of your upload, download, drag-drop logic stays unchanged
  // handleFileUpload, handleDrop, handleFileSelect, handleDownload, etc.

  return (
    <motion.div>
      {/* Your UI code unchanged */}
      {/* Make sure file upload area, session creation/join UI remains the same */}
    </motion.div>
  );
};

export default PassShare;
