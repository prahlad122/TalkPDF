"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ApiError, apiRequest } from "@/lib/api";
import DocumentChat, {
  type ActiveDocument,
  type ChatMessage,
  type ChatSource,
} from "@/components/DocumentChat";

interface User {
  id: string;
  email: string;
}

interface MeResponse {
  success: boolean;
  data: {
    user: User;
  };
}

interface UploadResponse {
  success: boolean;
  message: string;
  data: {
    id: string;
    filename: string;
    mimeType: string;
    fileSize: string | null;
    status: string;
    createdAt: string;
  };
}

interface ProcessResponse {
  success: boolean;
  message: string;
  data: {
    documentId: string;
    filename: string;
    totalPages: number;
    totalChunks: number;
    storedChunks: number;
    status: string;
  };
}

interface AskResponse {
  success: boolean;
  message: string;
  data: {
    documentId: string;
    filename: string;
    question: string;
    answer: string;
    sources: ChatSource[];
  };
}

type UploadStage = "idle" | "uploading" | "processing";

const recentChats = [
  { title: "Understanding project report", time: "10 min ago" },
  { title: "Research paper summary", time: "Yesterday" },
  { title: "Database architecture notes", time: "2 days ago" },
];

const suggestions = [
  {
    icon: "✦",
    title: "Summarize this document",
    description: "Get the key points in a few sentences.",
  },
  {
    icon: "⌕",
    title: "Find important information",
    description: "Search for specific facts and details.",
  },
  {
    icon: "▤",
    title: "Explain complex topics",
    description: "Understand difficult concepts easily.",
  },
];

function Logo() {
  return (
    <div className="flex items-center gap-3">
      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#91e52d] text-xl font-black text-[#10200d]">
        T
      </div>
      <div>
        <h1 className="text-xl font-bold tracking-tight text-white">
          Talk<span className="text-[#91e52d]">PDF</span>
        </h1>
        <p className="text-[10px] tracking-[2px] text-[#91a095]">
          YOUR DOCUMENT AI
        </p>
      </div>
    </div>
  );
}

export default function Home() {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [user, setUser] = useState<User | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadStage, setUploadStage] = useState<UploadStage>("idle");
  const [uploadError, setUploadError] = useState("");
  const [requiresLogin, setRequiresLogin] = useState(false);
  const [pendingDocument, setPendingDocument] = useState<ActiveDocument | null>(null);

  const [activeDocument, setActiveDocument] = useState<ActiveDocument | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isAsking, setIsAsking] = useState(false);
  const [chatError, setChatError] = useState("");

  useEffect(() => {
    let active = true;

    apiRequest<MeResponse>("/auth/me")
      .then((res) => {
        if (active) setUser(res.data.user);
      })
      .catch(() => {
        if (active) setUser(null);
      });

    return () => {
      active = false;
    };
  }, []);

  function handleResetWorkspace() {
    if (uploadStage !== "idle") return;
    setActiveDocument(null);
    setPendingDocument(null);
    setSelectedFile(null);
    setMessages([]);
    setUploadError("");
    setChatError("");
    setRequiresLogin(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  async function handleLogout() {
    try {
      await apiRequest("/auth/logout", { method: "POST" });
    } catch {
      // Ignore logout request errors and clear client state.
    }
    setUser(null);
    handleResetWorkspace();
  }

  async function processUploadedDocument(doc: ActiveDocument) {
    setUploadStage("processing");
    setUploadError("");
    setRequiresLogin(false);

    try {
      const processed = await apiRequest<ProcessResponse>("/documents/process", {
        method: "POST",
        body: JSON.stringify({ documentId: doc.id }),
      });

      setActiveDocument({
        id: doc.id,
        filename: doc.filename,
        totalPages: processed.data.totalPages,
        fileSize: doc.fileSize,
      });
      setPendingDocument(null);
      setMessages([]);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setRequiresLogin(true);
        setUploadError("Please log in to upload and chat with your PDF.");
      } else {
        setUploadError(
          err instanceof Error
            ? err.message
            : "Unable to process the PDF. Please try again."
        );
      }
    } finally {
      setUploadStage("idle");
    }
  }

  async function handleFile(file?: File) {
    if (!file || uploadStage !== "idle") return;

    const isPdfFile =
      file.type === "application/pdf" ||
      file.name.toLowerCase().endsWith(".pdf");

    if (!isPdfFile) {
      setUploadError("Please select a PDF file.");
      setRequiresLogin(false);
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setUploadError("PDF must not exceed 10 MB.");
      setRequiresLogin(false);
      return;
    }

    setSelectedFile(file);
    setPendingDocument(null);
    setUploadError("");
    setChatError("");
    setRequiresLogin(false);
    setUploadStage("uploading");

    let uploadedDoc: ActiveDocument | null = null;

    try {
      const formData = new FormData();
      formData.append("file", file);

      const uploaded = await apiRequest<UploadResponse>("/documents/upload", {
        method: "POST",
        body: formData,
      });

      uploadedDoc = {
        id: uploaded.data.id,
        filename: uploaded.data.filename,
        fileSize: uploaded.data.fileSize,
      };
      setPendingDocument(uploadedDoc);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setRequiresLogin(true);
        setUploadError("Please log in to upload and chat with your PDF.");
      } else {
        setUploadError(
          err instanceof Error
            ? err.message
            : "Unable to upload the PDF. Please try again."
        );
      }
      setSelectedFile(null);
      setUploadStage("idle");
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }

    if (uploadedDoc) {
      await processUploadedDocument(uploadedDoc);
    }
  }

  async function handleSendQuestion(question: string): Promise<boolean> {
    if (!activeDocument || isAsking) return false;

    const userMessageId = `user-${Date.now()}`;
    const userMessage: ChatMessage = {
      id: userMessageId,
      role: "user",
      content: question,
    };

    setMessages((prev) => [...prev, userMessage]);
    setIsAsking(true);
    setChatError("");
    setRequiresLogin(false);

    try {
      const response = await apiRequest<AskResponse>("/documents/ask", {
        method: "POST",
        body: JSON.stringify({
          documentId: activeDocument.id,
          question,
        }),
      });

      const assistantMessage: ChatMessage = {
        id: `assistant-${Date.now()}`,
        role: "assistant",
        content: response.data.answer,
        sources: response.data.sources,
      };

      setMessages((prev) => [...prev, assistantMessage]);
      return true;
    } catch (err) {
      setMessages((prev) => prev.filter((msg) => msg.id !== userMessageId));

      if (err instanceof ApiError && err.status === 401) {
        setRequiresLogin(true);
        setChatError("Your session expired. Please log in to continue chatting.");
      } else {
        setChatError(
          err instanceof Error
            ? err.message
            : "Unable to generate an answer. Please try again."
        );
      }
      return false;
    } finally {
      setIsAsking(false);
    }
  }

  const isBusy = uploadStage !== "idle";
  const userInitial = user?.email ? user.email.charAt(0).toUpperCase() : "U";

  return (
    <main className="flex h-screen overflow-hidden bg-[#0b120e] text-[#edf4ee]">
      {/* Sidebar */}
      <aside className="hidden w-[270px] shrink-0 flex-col border-r border-[#26372b] bg-[#0e1711] p-5 lg:flex">
        <Logo />

        <button
          type="button"
          onClick={handleResetWorkspace}
          disabled={isBusy}
          className="mt-10 flex h-12 items-center justify-center gap-2 rounded-xl bg-[#91e52d] text-sm font-bold text-[#10200d] transition hover:bg-[#a5f34a] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <span className="text-xl">+</span>
          New conversation
        </button>

        <div className="mt-9 space-y-2">
          <p className="mb-3 px-2 text-[10px] font-semibold tracking-[2px] text-[#718276]">
            WORKSPACE
          </p>

          <Link
            href="/documents"
            className="flex w-full items-center gap-3 rounded-lg bg-[#19271e] px-3 py-3 text-sm text-white transition hover:bg-[#24382a]"
          >
            <span className="text-[#91e52d]">▤</span>
            My documents
          </Link>

          <button
            type="button"
            className="flex w-full items-center gap-3 rounded-lg px-3 py-3 text-sm text-[#91a095] transition hover:bg-[#19271e] hover:text-white"
          >
            <span>◷</span>
            Conversation history
          </button>
        </div>

        <div className="mt-9">
          <div className="mb-4 flex items-center justify-between px-2">
            <p className="text-[10px] font-semibold tracking-[2px] text-[#718276]">
              RECENT CHATS
            </p>
            <span className="text-xs text-[#718276]">•••</span>
          </div>

          <div className="space-y-1">
            {recentChats.map((chat) => (
              <button
                key={chat.title}
                type="button"
                className="w-full rounded-lg px-3 py-3 text-left transition hover:bg-[#19271e]"
              >
                <p className="truncate text-sm text-[#d9e3da]">{chat.title}</p>
                <p className="mt-1 text-xs text-[#718276]">{chat.time}</p>
              </button>
            ))}
          </div>
        </div>

        <div className="mt-auto rounded-xl border border-[#26372b] bg-[#142019] p-4">
          <div className="flex items-center gap-2">
            <span className="text-[#91e52d]">✦</span>
            <p className="text-sm font-semibold">TalkPDF AI</p>
          </div>
          <p className="mt-2 text-xs leading-5 text-[#91a095]">
            Your personal document assistant. Ask questions and discover
            insights from your PDFs.
          </p>
          <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-[#26372b]">
            <div className="h-full w-1/4 rounded-full bg-[#91e52d]" />
          </div>
          <p className="mt-2 text-[10px] text-[#718276]">Your workspace</p>
        </div>
      </aside>

      {/* Main workspace */}
      <section className="flex min-h-0 min-w-0 flex-1 flex-col">
        {/* Header */}
        <header className="flex h-[76px] shrink-0 items-center justify-between border-b border-[#26372b] px-5 sm:px-8">
          <div className="lg:hidden">
            <Logo />
          </div>

          <div className="hidden lg:block">
            <p className="text-sm font-medium text-white">My workspace</p>
            <p className="mt-1 text-xs text-[#718276]">
              Your intelligent PDF assistant
            </p>
          </div>

          <div className="flex items-center gap-3">
            {user ? (
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="rounded-lg border border-[#344638] px-4 py-2 text-sm font-medium text-[#edf4ee] transition hover:border-[#91e52d] hover:text-[#91e52d]"
              >
                Logout
              </button>
            ) : (
              <Link
                href="/login"
                className="rounded-lg border border-[#344638] px-4 py-2 text-sm font-medium text-[#edf4ee] transition hover:border-[#91e52d] hover:text-[#91e52d]"
              >
                Login
              </Link>
            )}
            <div
              title={user?.email ?? "Guest"}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-[#24382a] text-sm font-semibold text-[#91e52d]"
            >
              {userInitial}
            </div>
          </div>
        </header>

        {/* Main content */}
        {activeDocument ? (
          <DocumentChat
            document={activeDocument}
            messages={messages}
            isAsking={isAsking}
            error={chatError}
            requiresLogin={requiresLogin}
            onSendQuestion={handleSendQuestion}
            onReset={handleResetWorkspace}
          />
        ) : (
          <div className="custom-scrollbar flex flex-1 flex-col items-center overflow-y-auto px-5 pt-6 pb-12 sm:px-8 sm:pt-8 sm:pb-16">
            <div className="w-full max-w-[850px]">
              {/* Welcome section */}
              <div className="text-center">
                <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-[#3a5630] bg-[#192b1c] text-3xl text-[#91e52d] shadow-[0_0_40px_rgba(145,229,45,0.08)]">
                  ✦
                </div>

                <p className="mb-2 text-xs font-semibold uppercase tracking-[3px] text-[#91e52d]">
                  Your AI document assistant
                </p>

                <h2 className="text-3xl font-bold tracking-tight text-white sm:text-5xl">
                  Chat with your <span className="text-[#91e52d]">PDFs.</span>
                </h2>

                <p className="mx-auto mt-3 max-w-lg text-sm leading-7 text-[#91a095] sm:text-base">
                  Upload your documents, ask questions, and get accurate answers
                  with references directly from your files.
                </p>
              </div>

              {/* Upload area */}
              <div
                onDragOver={(event) => {
                  event.preventDefault();
                  if (!isBusy) setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(event) => {
                  event.preventDefault();
                  setIsDragging(false);
                  void handleFile(event.dataTransfer.files?.[0]);
                }}
                onClick={() => {
                  if (!isBusy) fileInputRef.current?.click();
                }}
                className={`group mt-8 rounded-2xl border border-dashed bg-[#111d16] p-7 text-center transition sm:p-10 ${
                  isBusy
                    ? "cursor-wait border-[#91e52d]/60 bg-[#142219]"
                    : isDragging
                      ? "cursor-pointer border-[#91e52d] bg-[#16281c]"
                      : "cursor-pointer border-[#496044] hover:border-[#91e52d] hover:bg-[#142219]"
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/pdf,.pdf"
                  disabled={isBusy}
                  className="hidden"
                  onChange={(event) => void handleFile(event.target.files?.[0])}
                />

                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#243b26] text-2xl text-[#91e52d] transition group-hover:scale-105">
                  {isBusy ? (
                    <span className="h-6 w-6 animate-spin rounded-full border-2 border-[#91e52d]/30 border-t-[#91e52d]" />
                  ) : (
                    "↑"
                  )}
                </div>

                <h3 className="mt-5 text-lg font-semibold text-white">
                  {uploadStage === "uploading"
                    ? "Uploading your PDF..."
                    : uploadStage === "processing"
                      ? "Processing PDF for chat..."
                      : "Upload your PDF"}
                </h3>

                <p className="mt-2 text-sm text-[#91a095]">
                  {isBusy && selectedFile
                    ? selectedFile.name
                    : "Drag and drop your file here, or browse your computer"}
                </p>

                <p className="mt-4 text-xs text-[#718276]">
                  {uploadStage === "processing"
                    ? "Extracting text and indexing pages — large PDFs may pause briefly for API rate limits"
                    : "PDF format · Maximum file size 10 MB"}
                </p>

                <button
                  type="button"
                  disabled={isBusy}
                  onClick={(event) => {
                    event.stopPropagation();
                    fileInputRef.current?.click();
                  }}
                  className="mt-7 rounded-xl bg-[#91e52d] px-7 py-3 text-sm font-bold text-[#10200d] transition hover:bg-[#a5f34a] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isBusy ? "Please wait..." : "Browse files"}
                </button>
              </div>

              {uploadError && (
                <div
                  role="alert"
                  className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300"
                >
                  <span className="min-w-0 flex-1 break-words">{uploadError}</span>
                  <div className="flex shrink-0 items-center gap-3">
                    {pendingDocument && !requiresLogin && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void processUploadedDocument(pendingDocument)}
                        className="rounded-lg bg-[#91e52d] px-3.5 py-1.5 text-xs font-bold text-[#10200d] transition hover:bg-[#a5f34a] disabled:opacity-50"
                      >
                        Retry processing
                      </button>
                    )}
                    {requiresLogin && (
                      <Link
                        href="/login"
                        className="font-semibold text-[#91e52d] hover:underline"
                      >
                        Go to login
                      </Link>
                    )}
                  </div>
                </div>
              )}

              {/* Suggestions */}
              <div className="mt-12">
                <div className="mb-5 flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-white">
                    What can you do with TalkPDF?
                  </h3>
                  <span className="text-xs text-[#718276]">Explore features</span>
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  {suggestions.map((item) => (
                    <div
                      key={item.title}
                      className="rounded-xl border border-[#26372b] bg-[#111d16] p-5 transition hover:-translate-y-1 hover:border-[#526a3d]"
                    >
                      <div className="mb-4 flex h-9 w-9 items-center justify-center rounded-lg bg-[#243b26] text-lg text-[#91e52d]">
                        {item.icon}
                      </div>
                      <h4 className="text-sm font-semibold text-white">
                        {item.title}
                      </h4>
                      <p className="mt-2 text-xs leading-5 text-[#91a095]">
                        {item.description}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Bottom note */}
              <div className="mt-12 flex flex-wrap items-center justify-center gap-5 text-xs text-[#718276]">
                <span>✦ AI-powered answers</span>
                <span>•</span>
                <span>PDF page references</span>
                <span>•</span>
                <span>Your documents stay private</span>
              </div>
            </div>
          </div>
        )}
      </section>
    </main>
  );
}
