"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";

export interface ActiveDocument {
  id: string;
  filename: string;
  totalPages?: number;
  fileSize?: string | null;
}

export interface ChatSource {
  chunkId: string;
  chunkIndex: number;
  pageNumber: number | null;
  similarity: number;
  content: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources?: ChatSource[];
}

interface DocumentChatProps {
  document: ActiveDocument;
  messages: ChatMessage[];
  isAsking: boolean;
  error: string;
  requiresLogin: boolean;
  onSendQuestion: (question: string) => Promise<boolean>;
  onReset: () => void;
}

const starterPrompts = [
  "Summarize this document in a few key points.",
  "What are the most important facts or conclusions?",
  "Explain the main topics in simple terms.",
];

function formatFileSize(size?: string | null): string | null {
  if (!size) return null;
  const bytes = Number(size);
  if (!Number.isFinite(bytes) || bytes <= 0) return null;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getSourcePagesLabel(sources: ChatSource[]): string {
  const pages = Array.from(
    new Set(
      sources
        .map((s) => s.pageNumber)
        .filter((p): p is number => typeof p === "number" && p > 0)
    )
  ).sort((a, b) => a - b);

  if (pages.length === 0) return `${sources.length} reference${sources.length > 1 ? "s" : ""}`;
  return pages.length === 1 ? `Page ${pages[0]}` : `Pages ${pages.join(", ")}`;
}

export default function DocumentChat({
  document,
  messages,
  isAsking,
  error,
  requiresLogin,
  onSendQuestion,
  onReset,
}: DocumentChatProps) {
  const [input, setInput] = useState("");
  const [expandedSources, setExpandedSources] = useState<Record<string, boolean>>({});
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isAsking]);

  async function submitQuestion(raw: string) {
    const trimmed = raw.trim();
    if (!trimmed || isAsking) return;

    setInput("");
    const ok = await onSendQuestion(trimmed);
    if (!ok) {
      setInput(trimmed);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submitQuestion(input);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void submitQuestion(input);
    }
  }

  function toggleSources(messageId: string) {
    setExpandedSources((prev) => ({ ...prev, [messageId]: !prev[messageId] }));
  }

  const sizeLabel = formatFileSize(document.fileSize);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Active document bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#26372b] bg-[#0e1711]/70 px-5 py-3 sm:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#243b26] text-base text-[#91e52d]">
            ▤
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-white" title={document.filename}>
              {document.filename}
            </p>
            <div className="mt-0.5 flex items-center gap-2 text-xs text-[#91a095]">
              <span className="inline-flex items-center gap-1 text-[#91e52d]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#91e52d]" />
                Ready
              </span>
              {typeof document.totalPages === "number" && (
                <>
                  <span>·</span>
                  <span>
                    {document.totalPages} {document.totalPages === 1 ? "page" : "pages"}
                  </span>
                </>
              )}
              {sizeLabel && (
                <>
                  <span>·</span>
                  <span>{sizeLabel}</span>
                </>
              )}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onReset}
          className="rounded-lg border border-[#344638] px-3.5 py-2 text-xs font-medium text-[#edf4ee] transition hover:border-[#91e52d] hover:text-[#91e52d]"
        >
          Upload another PDF
        </button>
      </div>

      {/* Messages area */}
      <div className="custom-scrollbar flex-1 overflow-y-auto px-5 py-6 sm:px-8">
        <div className="mx-auto flex w-full max-w-[850px] flex-col gap-5">
          {messages.length === 0 ? (
            <div className="py-10 text-center">
              <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-[#3a5630] bg-[#192b1c] text-2xl text-[#91e52d]">
                ✦
              </div>
              <h2 className="text-2xl font-bold text-white">
                Your PDF is ready
              </h2>
              <p className="mx-auto mt-2 max-w-md text-sm text-[#91a095]">
                Ask any question about{" "}
                <span className="font-medium text-[#edf4ee]">{document.filename}</span>{" "}
                and get answers with page references.
              </p>

              <div className="mt-7 grid gap-3 sm:grid-cols-3">
                {starterPrompts.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    disabled={isAsking}
                    onClick={() => void submitQuestion(prompt)}
                    className="rounded-xl border border-[#26372b] bg-[#111d16] p-4 text-left text-xs leading-5 text-[#d9e3da] transition hover:-translate-y-0.5 hover:border-[#91e52d]/60 hover:bg-[#142219] disabled:opacity-50"
                  >
                    <span className="mb-2 block text-[#91e52d]">✦</span>
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((message) => {
              const isUser = message.role === "user";
              const sources = message.sources ?? [];
              const isExpanded = Boolean(expandedSources[message.id]);

              if (isUser) {
                return (
                  <div key={message.id} className="flex justify-end">
                    <div className="max-w-[85%] rounded-2xl rounded-br-sm border border-[#3a5630] bg-[#192b1c] px-4 py-3 text-sm leading-6 text-[#edf4ee] whitespace-pre-wrap sm:max-w-[75%]">
                      {message.content}
                    </div>
                  </div>
                );
              }

              return (
                <div key={message.id} className="flex items-start gap-3">
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#3a5630] bg-[#192b1c] text-sm text-[#91e52d]">
                    ✦
                  </div>
                  <div className="min-w-0 max-w-[88%] flex-1 rounded-2xl rounded-tl-sm border border-[#26372b] bg-[#111d16] px-4 py-3.5 text-sm leading-7 text-[#edf4ee]">
                    <p className="whitespace-pre-wrap">{message.content}</p>

                    {sources.length > 0 && (
                      <div className="mt-3 border-t border-[#26372b] pt-2.5">
                        <button
                          type="button"
                          onClick={() => toggleSources(message.id)}
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#91e52d] transition hover:underline"
                        >
                          <span>Sources: {getSourcePagesLabel(sources)}</span>
                          <span className="text-[10px]">{isExpanded ? "▲" : "▼"}</span>
                        </button>

                        {isExpanded && (
                          <div className="mt-2.5 space-y-2">
                            {sources.map((source) => (
                              <div
                                key={source.chunkId}
                                className="rounded-lg border border-[#26372b] bg-[#0b120e] p-3 text-xs leading-5 text-[#91a095]"
                              >
                                <p className="mb-1 font-semibold text-[#d9e3da]">
                                  {source.pageNumber ? `Page ${source.pageNumber}` : `Excerpt ${source.chunkIndex + 1}`}
                                </p>
                                <p className="line-clamp-4 whitespace-pre-wrap">
                                  {source.content}
                                </p>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}

          {isAsking && (
            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#3a5630] bg-[#192b1c] text-sm text-[#91e52d]">
                ✦
              </div>
              <div className="rounded-2xl rounded-tl-sm border border-[#26372b] bg-[#111d16] px-4 py-3 text-sm text-[#91a095]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-[#91e52d]" />
                  <span className="h-2 w-2 animate-pulse rounded-full bg-[#91e52d] [animation-delay:150ms]" />
                  <span className="h-2 w-2 animate-pulse rounded-full bg-[#91e52d] [animation-delay:300ms]" />
                  <span className="ml-1.5">Searching document...</span>
                </span>
              </div>
            </div>
          )}

          <div ref={bottomRef} />
        </div>
      </div>

      {/* Composer */}
      <div className="border-t border-[#26372b] bg-[#0e1711] px-5 py-4 sm:px-8">
        <div className="mx-auto w-full max-w-[850px]">
          {error && (
            <div
              role="alert"
              className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-300"
            >
              <span>{error}</span>
              {requiresLogin && (
                <Link
                  href="/login"
                  className="font-semibold text-[#91e52d] hover:underline"
                >
                  Log in
                </Link>
              )}
            </div>
          )}

          <form
            onSubmit={handleSubmit}
            className="flex items-end gap-3 rounded-2xl border border-[#344638] bg-[#111d16] p-2.5 transition focus-within:border-[#91e52d]"
          >
            <textarea
              rows={1}
              maxLength={4000}
              disabled={isAsking}
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={`Ask a question about ${document.filename}...`}
              className="custom-scrollbar max-h-36 min-h-[42px] flex-1 resize-none bg-transparent px-2.5 py-2 text-sm text-white outline-none placeholder:text-[#718276] disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={isAsking || !input.trim()}
              aria-label="Send question"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#91e52d] text-lg font-bold text-[#10200d] transition hover:bg-[#a5f34a] disabled:cursor-not-allowed disabled:opacity-40"
            >
              ↑
            </button>
          </form>
          <p className="mt-2 text-center text-[11px] text-[#718276]">
            Press Enter to send · Shift + Enter for a new line
          </p>
        </div>
      </div>
    </div>
  );
}
