/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect } from 'react';
import {
  X,
  Send,
  User,
  Sparkles,
  RefreshCw,
  ChevronDown,
  ImagePlus,
  Link2,
  Trash2,
  Bot,
} from 'lucide-react';
import { getAuthToken } from '../utils/authSession';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  imagePreview?: string;
  timestamp: string;
}

interface StudentAiAssistantProps {
  studentName?: string;
  courseName?: string;
  institutionName?: string;
  userRole?: string;
  defaultOpen?: boolean;
  embedded?: boolean;
}

export default function StudentAiAssistant({
  studentName = 'Scholar',
  courseName,
  institutionName = 'SWANNEXA AI Campus',
  userRole = 'STUDENT',
  defaultOpen = false,
  embedded = false,
}: StudentAiAssistantProps) {
  const [isOpen, setIsOpen] = useState(defaultOpen || embedded);
  const [isMinimized, setIsMinimized] = useState(false);
  const [inputMessage, setInputMessage] = useState('');
  const [attachedImageDataUrl, setAttachedImageDataUrl] = useState<string | null>(null);
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome-astra-1',
      role: 'assistant',
      content: `Hello ${studentName}! I am ChatGPT Astra, your multimodal AI Academic Tutor for ${institutionName}.\n\nAsk questions about ${courseName || 'your syllabus, assignments, timetables, or exams'} — or attach a diagram, textbook page, or code screenshot for step-by-step explanations.`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    if ((isOpen || embedded) && !isMinimized) {
      scrollToBottom();
    }
  }, [messages, isOpen, isMinimized, embedded]);

  const handleImageFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    setAttachmentError(null);
    const file = e.target.files?.[0];
    if (!file) return;

    const allowedTypes = ['image/png', 'image/jpeg', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      setAttachmentError('Unsupported image format. Please choose PNG, JPEG, or WebP.');
      return;
    }

    if (file.size > 4 * 1024 * 1024) {
      setAttachmentError('Image exceeds the 4 MB size limit.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAttachedImageDataUrl(reader.result);
        setImageUrlInput('');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSendMessage = async (customPrompt?: string) => {
    const textToSend = customPrompt !== undefined ? customPrompt : inputMessage;
    const hasImage = Boolean(attachedImageDataUrl || imageUrlInput.trim());
    if ((!textToSend.trim() && !hasImage) || loading) return;

    const displayPrompt = textToSend.trim() || 'Explain the attached image in detail for my studies.';
    const currentPreview = attachedImageDataUrl || (imageUrlInput.trim() || undefined);

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: displayPrompt,
      imagePreview: currentPreview,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    const payloadImageDataUrl = attachedImageDataUrl;
    const payloadImageUrl = imageUrlInput.trim();

    setMessages((prev) => [...prev, userMsg]);
    if (customPrompt === undefined) setInputMessage('');
    setAttachedImageDataUrl(null);
    setImageUrlInput('');
    setShowUrlInput(false);
    setAttachmentError(null);
    setLoading(true);

    try {
      const apiMessages = [...messages, userMsg].map((m) => ({
        role: m.role,
        content: m.content,
      }));

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      const token = getAuthToken();
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      const response = await fetch('/api/ai/chat', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          messages: apiMessages,
          userRole,
          courseContext: courseName,
          institutionName,
          imageDataUrl: payloadImageDataUrl || undefined,
          imageUrl: payloadImageUrl || undefined,
        }),
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.error || `Server error ${response.status}`);
      }

      const data = await response.json();

      const aiMsg: ChatMessage = {
        id: `astra-${Date.now()}`,
        role: 'assistant',
        content: data.reply || 'ChatGPT Astra processed your query. Ask follow-up questions anytime.',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };

      setMessages((prev) => [...prev, aiMsg]);
    } catch (err: any) {
      const errorMsg: ChatMessage = {
        id: `err-${Date.now()}`,
        role: 'assistant',
        content: `Unable to reach ChatGPT Astra AI Engine.\n\n${err?.message || 'Please check server configuration and try again.'}`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const clearChat = () => {
    setMessages([
      {
        id: `welcome-astra-${Date.now()}`,
        role: 'assistant',
        content: `Session cleared. Ask ChatGPT Astra about ${courseName || 'any subject'}, or upload a diagram/image for visual study guidance.`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
    ]);
    setAttachedImageDataUrl(null);
    setImageUrlInput('');
    setAttachmentError(null);
  };

  const suggestedPrompts = [
    'Summarize key exam concepts',
    'Brainstorm assignment architecture',
    'Build a 7-day study timetable',
    'Explain this attached diagram step-by-step',
  ];

  const renderAssistantPanel = () => (
    <div
      className={
        embedded
          ? 'w-full h-[640px] glass-panel rounded-2xl shadow-2xl flex flex-col overflow-hidden'
          : `fixed z-50 transition-all duration-300 ${
              isMinimized
                ? 'bottom-6 right-6 w-80 h-14'
                : 'bottom-6 right-6 w-[92vw] sm:w-[440px] h-[610px] max-h-[86vh]'
            } bg-[#060b1d] border border-blue-500/30 rounded-2xl shadow-2xl flex flex-col overflow-hidden`
      }
    >
      {/* Header */}
      <div className="bg-[#091128] border-b border-blue-500/20 p-3.5 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-500/20 to-violet-500/25 border border-blue-400/35 flex items-center justify-center shrink-0 text-blue-300">
            <Bot className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-xs font-bold text-slate-100">ChatGPT Astra</h3>
              <span className="text-[10px] text-violet-300 font-mono">Multimodal</span>
            </div>
            <p className="text-[10px] text-slate-400">Student Academic Support · {institutionName}</p>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={clearChat}
            className="p-1.5 text-slate-400 hover:text-blue-300 hover:bg-slate-800/70 rounded transition-colors cursor-pointer"
            title="Reset Session"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
          {!embedded && (
            <>
              <button
                type="button"
                onClick={() => setIsMinimized(!isMinimized)}
                className="p-1.5 text-slate-400 hover:text-slate-200 hover:bg-slate-800/70 rounded transition-colors cursor-pointer"
                title={isMinimized ? 'Expand' : 'Minimize'}
              >
                <ChevronDown className={`w-4 h-4 transition-transform ${isMinimized ? 'rotate-180' : ''}`} />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="p-1.5 text-slate-400 hover:text-rose-400 hover:bg-slate-800/70 rounded transition-colors cursor-pointer"
                title="Close ChatGPT Astra"
              >
                <X className="w-4 h-4" />
              </button>
            </>
          )}
        </div>
      </div>

      {!isMinimized && (
        <>
          {/* Messages Body */}
          <div className="flex-grow p-4 overflow-y-auto space-y-4 bg-[#050918]/95 text-xs">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex items-start gap-2.5 ${
                  msg.role === 'user' ? 'flex-row-reverse' : 'flex-row'
                }`}
              >
                <div
                  className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                    msg.role === 'user'
                      ? 'bg-gradient-to-br from-blue-500 to-violet-600 text-white font-bold'
                      : 'bg-[#0b132b] border border-blue-500/30 text-blue-300'
                  }`}
                >
                  {msg.role === 'user' ? <User className="w-3.5 h-3.5" /> : <Sparkles className="w-3.5 h-3.5" />}
                </div>

                <div
                  className={`max-w-[82%] rounded-xl p-3 space-y-2 ${
                    msg.role === 'user'
                      ? 'bg-gradient-to-br from-blue-600 to-violet-600 text-white rounded-tr-none'
                      : 'bg-[#0b132b] border border-slate-800 text-slate-200 rounded-tl-none leading-relaxed'
                  }`}
                >
                  {msg.imagePreview && (
                    <div className="rounded-lg overflow-hidden border border-white/15 bg-black/30 max-h-40">
                      <img
                        src={msg.imagePreview}
                        alt="Attached study reference"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-contain max-h-40"
                      />
                    </div>
                  )}
                  <div className="whitespace-pre-wrap font-sans text-xs">{msg.content}</div>
                  <span
                    className={`text-[9px] font-mono block text-right ${
                      msg.role === 'user' ? 'text-blue-100/80' : 'text-slate-500'
                    }`}
                  >
                    {msg.timestamp}
                  </span>
                </div>
              </div>
            ))}

            {loading && (
              <div className="flex items-center gap-2 text-slate-300 text-xs bg-[#0b132b] p-2.5 rounded-lg border border-blue-500/20 max-w-fit">
                <div className="w-4 h-4 rounded-full border-2 border-blue-400 border-t-transparent animate-spin shrink-0" />
                <span>ChatGPT Astra is analyzing...</span>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Suggested Prompts */}
          <div className="px-3 py-2 bg-[#091128]/70 border-t border-slate-800/80 overflow-x-auto flex gap-1.5 scrollbar-none shrink-0">
            {suggestedPrompts.map((promptText, idx) => (
              <button
                type="button"
                key={idx}
                onClick={() => handleSendMessage(promptText)}
                disabled={loading}
                className="whitespace-nowrap text-[11px] bg-[#0d1734] hover:bg-blue-500/15 text-blue-300 border border-blue-500/20 px-2.5 py-1 rounded-md transition-colors shrink-0 cursor-pointer disabled:opacity-50"
              >
                {promptText}
              </button>
            ))}
          </div>

          {/* Image Attachment Preview & URL Field */}
          {(attachedImageDataUrl || showUrlInput || attachmentError) && (
            <div className="px-3 py-2 bg-[#080f24] border-t border-slate-800 space-y-2 shrink-0">
              {attachmentError && (
                <p className="text-[11px] text-rose-400 font-medium">{attachmentError}</p>
              )}
              {attachedImageDataUrl && (
                <div className="flex items-center justify-between gap-2 bg-[#0d1734] border border-blue-500/25 rounded-lg p-1.5">
                  <div className="flex items-center gap-2">
                    <img
                      src={attachedImageDataUrl}
                      alt="Upload preview"
                      className="w-10 h-10 rounded object-cover border border-slate-700"
                    />
                    <span className="text-[11px] text-slate-300 font-mono">Image ready for multimodal analysis</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAttachedImageDataUrl(null)}
                    className="p-1 text-slate-400 hover:text-rose-400 cursor-pointer"
                    title="Remove image"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
              {showUrlInput && (
                <div className="flex items-center gap-2">
                  <input
                    type="url"
                    value={imageUrlInput}
                    onChange={(e) => {
                      setImageUrlInput(e.target.value);
                      if (e.target.value) setAttachedImageDataUrl(null);
                    }}
                    placeholder="https://... (public PNG/JPEG/WebP image URL)"
                    className="flex-grow bg-[#050918] border border-slate-700 focus:border-blue-400 rounded-md px-2.5 py-1.5 text-[11px] text-slate-100 placeholder-slate-500 focus:outline-none font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setShowUrlInput(false);
                      setImageUrlInput('');
                    }}
                    className="text-[11px] text-slate-400 hover:text-white px-2 py-1 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Input Bar */}
          <div className="p-3 bg-[#091128] border-t border-slate-800 shrink-0 space-y-1.5">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleImageFileSelect}
              className="hidden"
            />
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={loading}
                className="p-2 bg-[#0d1734] hover:bg-blue-500/20 border border-slate-700 text-blue-300 rounded-lg transition-colors cursor-pointer shrink-0"
                title="Attach Study Image or Diagram (PNG, JPEG, WebP max 4MB)"
              >
                <ImagePlus className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setShowUrlInput((prev) => !prev)}
                disabled={loading}
                className={`p-2 border rounded-lg transition-colors cursor-pointer shrink-0 ${
                  showUrlInput || imageUrlInput
                    ? 'bg-violet-500/20 border-violet-400/50 text-violet-300'
                    : 'bg-[#0d1734] hover:bg-violet-500/15 border-slate-700 text-slate-300'
                }`}
                title="Attach Public HTTPS Image URL"
              >
                <Link2 className="w-4 h-4" />
              </button>
              <input
                type="text"
                value={inputMessage}
                onChange={(e) => setInputMessage(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Ask ChatGPT Astra or attach a problem image..."
                disabled={loading}
                className="flex-grow bg-[#050918] border border-slate-700 focus:border-blue-400 rounded-lg px-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => handleSendMessage()}
                disabled={(!inputMessage.trim() && !attachedImageDataUrl && !imageUrlInput.trim()) || loading}
                className="bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 disabled:opacity-40 text-white p-2 rounded-lg font-bold transition-all cursor-pointer shrink-0"
                title="Send to ChatGPT Astra"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
            <p className="text-[10px] text-slate-500 font-mono text-center">
              ChatGPT Astra · Multimodal Support · Text + Image Analysis
            </p>
          </div>
        </>
      )}
    </div>
  );

  if (embedded) {
    return renderAssistantPanel();
  }

  return (
    <>
      {!isOpen && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="fixed bottom-6 right-6 z-40 bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white px-4 py-3 rounded-xl shadow-xl shadow-blue-900/40 border border-blue-400/30 flex items-center gap-3 font-semibold transition-all cursor-pointer"
          title="Open ChatGPT Astra Student AI Support"
        >
          <div className="w-8 h-8 rounded-lg bg-[#050918]/70 flex items-center justify-center shrink-0 border border-blue-300/30">
            <Bot className="w-4 h-4 text-blue-300" />
          </div>
          <div className="text-left hidden sm:block">
            <p className="text-[10px] uppercase font-mono tracking-wider text-blue-200 leading-none">
              ChatGPT Astra
            </p>
            <p className="text-xs font-bold text-white leading-tight mt-0.5">
              Student AI Support
            </p>
          </div>
          <Sparkles className="w-4 h-4 text-violet-200 shrink-0" />
        </button>
      )}

      {isOpen && renderAssistantPanel()}
    </>
  );
}
