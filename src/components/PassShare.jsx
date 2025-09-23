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
      if (stompClientRef.current) stompClientRef.current.disconnect();
    };
  }, []);

  const generatePasskey = async () => {
    if (!user?.username) return toast.error('Please log in');
    setIsLoading(true);
    let result = '';
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    for (let i = 0; i < 8; i++) result += chars.charAt(Math.floor(Math.random() * chars.length));
    setPasskey(result);
    try {
      await axios.post(`${config.url}/api/sessions/create`, { passkey: result, username: user.username });
      setIsInSession(true);
      toast.success(`Session created: ${result}`);
      connectWebSocket(result);
      fetchSessionFiles(result);
    } catch (err) {
      toast.error('Failed to create session: ' + (err.response?.data?.message || err.message));
      setPasskey('');
    } finally { setIsLoading(false); }
  };

  const handleJoin = async () => {
    if (!user?.username) return toast.error('Please log in');
    if (!joinPasskey.trim()) return toast.error('Enter a passkey');
    setIsLoading(true);
    try {
      await axios.post(`${config.url}/api/sessions/join`, { passkey: joinPasskey, username: user.username });
      setPasskey(joinPasskey);
      setIsInSession(true);
      toast.success('Joined session!');
      connectWebSocket(joinPasskey);
      fetchSessionFiles(joinPasskey);
    } catch (err) {
      toast.error('Failed to join session: ' + (err.response?.data?.message || err.message));
    } finally {
      setIsLoading(false);
      setJoinPasskey('');
    }
  };

  const connectWebSocket = (passkey) => {
    if (stompClientRef.current) stompClientRef.current.disconnect();
    const socket = new SockJS(`${config.url}/ws`);
    const stompClient = Stomp.over(socket);
    stompClient.debug = null;

    stompClient.connect({}, () => {
      stompClient.subscribe(`/topic/session/${passkey}`, () => fetchSessionFiles(passkey));
    }, () => {
      setTimeout(() => connectWebSocket(passkey), 5000);
    });

    stompClientRef.current = stompClient;
  };

  const fetchSessionFiles = async (passkey) => {
    try {
      const res = await axios.get(`${config.url}/api/sessions/files/${passkey}`);
      setFiles(res.data);
    } catch (err) {
      toast.error('Failed to fetch files: ' + (err.response?.data?.message || err.message));
    }
  };

  const copyPasskey = () => {
    if (passkey) {
      navigator.clipboard.writeText(passkey);
      toast.success('Passkey copied!');
    }
  };

  const handleFileUpload = async (file) => {
    if (!user?.id) return toast.error('Please log in');
    if (file.size > 10 * 1024 * 1024) return toast.error('Max 10MB');

    const tempId = `temp-${Date.now()}`;
    setUploadProgress((prev) => ({ ...prev, [tempId]: 0 }));

    const formData = new FormData();
    formData.append('file', file);

    try {
      await axios.post(`${config.url}/api/sessions/upload/${passkey}/${user.id}`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: (e) => {
          const percent = Math.round((e.loaded * 100) / e.total);
          setUploadProgress((prev) => ({ ...prev, [tempId]: percent }));
        },
      });
      toast.success('Uploaded successfully');
      fetchSessionFiles(passkey);
    } catch (err) {
      toast.error('Upload failed: ' + (err.response?.data?.message || err.message));
    } finally {
      setUploadProgress((prev) => {
        const p = { ...prev }; delete p[tempId]; return p;
      });
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    Array.from(e.dataTransfer.files).forEach(handleFileUpload);
  };

  const handleFileSelect = (e) => {
    if (e.target.files) Array.from(e.target.files).forEach(handleFileUpload);
  };

  const handleDownload = async (fileId, fileName) => {
    setDownloadProgress((prev) => ({ ...prev, [fileId]: 0 }));
    try {
      const res = await axios.get(`${config.url}/api/file/download/${fileId}`, {
        responseType: 'blob',
        onDownloadProgress: (e) => {
          const percent = Math.round((e.loaded * 100) / e.total);
          setDownloadProgress((prev) => ({ ...prev, [fileId]: percent }));
        },
      });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', fileName);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      toast.success(`Downloaded ${fileName}`);
    } catch (err) {
      toast.error('Download failed: ' + (err.response?.data?.message || err.message));
    } finally {
      setDownloadProgress((prev) => { const p = { ...prev }; delete p[fileId]; return p; });
    }
  };

  if (!isInSession) {
    return (
      <div className="max-w-4xl mx-auto mt-20 p-6">
        <h1 className="text-3xl text-white mb-4">Secure File Sharing</h1>
        <input type="text" value={passkey} readOnly placeholder="Generated passkey" />
        <button onClick={generatePasskey}>Generate Passkey</button>
        <input type="text" value={joinPasskey} onChange={(e) => setJoinPasskey(e.target.value)} placeholder="Join passkey" />
        <button onClick={handleJoin}>Join Session</button>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto mt-20 p-6">
      <h1 className="text-2xl text-white mb-4">Session: {passkey}</h1>
      <div onDrop={handleDrop} onDragOver={(e) => e.preventDefault()} className="border-2 p-6 rounded">
        <input type="file" ref={fileInputRef} onChange={handleFileSelect} multiple hidden />
        <button onClick={() => fileInputRef.current?.click()}>Upload Files</button>
      </div>
      <div>
        {files.map(file => (
          <div key={file.id} className="flex justify-between">
            <span>{file.fileName}</span>
            <button onClick={() => handleDownload(file.id, file.fileName)}>Download</button>
          </div>
        ))}
      </div>
    </div>
  );
};

export default PassShare;
