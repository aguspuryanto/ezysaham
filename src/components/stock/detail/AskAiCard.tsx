"use client";
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import Link from "next/link";
import { LoaderCircle, SendHorizontal, Sparkles, X } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { ASK_PRESETS, HISTORY_MAX, QUESTION_MAX } from "@/lib/ai/askPresets";
import { cn } from "@/lib/utils";

type Message = { role: "user"; text: string } | { role: "ai"; text: string; basis: string[] } | { role: "error"; text: string; login?: boolean };

/**
 * Tanya AI: tombol melayang di tepi kanan (tengah layar) yang membuka panel tanya-jawab tentang satu saham.
 * Jawaban disusun AI HANYA dari data EzySaham (lihat lib/ai/askAi.ts) dan diperiksa agar tidak berisi
 * rekomendasi jual/beli. Panel tetap ter-mount saat ditutup, jadi percakapan tidak hilang.
 */
export function AskAiCard({ symbol }: { symbol: string }) {
  const [open, setOpen] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        launcherRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <button
        ref={launcherRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls="ask-ai-panel"
        title={`Tanya AI tentang ${symbol}`}
        className={cn(
          "fixed top-1/2 right-0 z-40 flex -translate-y-1/2 flex-col items-center gap-1.5 rounded-l-xl bg-primary px-2 py-3 text-xs font-semibold text-primary-foreground shadow-lg transition-opacity hover:opacity-90",
          open && "pointer-events-none opacity-0",
        )}
      >
        <Sparkles className="size-4" aria-hidden />
        <span className="[writing-mode:vertical-rl]">Tanya AI</span>
      </button>

      <section
        id="ask-ai-panel"
        role="dialog"
        aria-modal="false"
        aria-label={`Tanya AI tentang ${symbol}`}
        hidden={!open}
        className={cn(
          "fixed top-1/2 right-2 left-2 z-50 flex max-h-[min(640px,80dvh)] -translate-y-1/2 flex-col rounded-2xl border bg-card shadow-2xl sm:left-auto sm:w-[400px]",
          !open && "hidden",
        )}
      >
        <AskAiBody symbol={symbol} inputRef={inputRef} onClose={() => setOpen(false)} />
      </section>
    </>
  );
}

function AskAiBody({ symbol, inputRef, onClose }: { symbol: string; inputRef: React.RefObject<HTMLTextAreaElement | null>; onClose: () => void }) {
  const { user, loading: authLoading } = useAuth();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const [quota, setQuota] = useState<{ remaining: number; limit: number } | null>(null);
  const [usedPresets, setUsedPresets] = useState<string[]>([]);
  const listRef = useRef<HTMLDivElement>(null);

  const scrollDown = () => requestAnimationFrame(() => listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" }));

  async function ask(question: string, presetId?: string) {
    if (pending) return;
    const history = messages
      .filter((m): m is Extract<Message, { role: "user" | "ai" }> => m.role === "user" || m.role === "ai")
      .slice(-HISTORY_MAX)
      .map((m) => ({ role: m.role, text: m.text }));
    setMessages((ms) => [...ms, { role: "user", text: question }]);
    setPending(true);
    scrollDown();
    try {
      const res = await fetch(`/api/stocks/${symbol}/ask`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(presetId ? { presetId, history } : { question, history }),
      });
      const data = await res.json().catch(() => ({}));
      if (typeof data.remaining === "number") setQuota({ remaining: data.remaining, limit: data.limit });
      if (!res.ok) {
        setMessages((ms) => [...ms, { role: "error", text: data.error ?? "AI sementara tidak tersedia.", login: data.code === "login" }]);
      } else {
        setMessages((ms) => [...ms, { role: "ai", text: data.answer, basis: data.basis ?? [] }]);
        if (presetId) setUsedPresets((p) => [...p, presetId]);
      }
    } catch {
      setMessages((ms) => [...ms, { role: "error", text: "Koneksi gagal. Coba lagi." }]);
    } finally {
      setPending(false);
      scrollDown();
    }
  }

  function submit(e?: FormEvent) {
    e?.preventDefault();
    const q = input.trim();
    if (q.length < 3) return;
    setInput("");
    void ask(q);
  }

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
  };

  const presets = ASK_PRESETS.filter((p) => !usedPresets.includes(p.id));

  return (
    <>
      <header className="flex items-start justify-between gap-3 border-b px-4 py-3">
        <div className="min-w-0">
          <h2 className="flex items-center gap-1.5 text-sm font-semibold">
            <Sparkles className="size-4 text-violet-500" aria-hidden /> Tanya AI tentang {symbol}
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">AI menjawab dari data EzySaham di halaman ini.</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Tutup Tanya AI" className="grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground">
          <X className="size-4" aria-hidden />
        </button>
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-3 px-4 py-3">
        {!authLoading && !user ? (
          <div className="rounded-xl border border-dashed p-4 text-[13px]">
            <p className="font-medium">Masuk untuk memakai Tanya AI</p>
            <p className="mt-0.5 text-muted-foreground">Gratis: 5 pertanyaan per hari, ditambah pertanyaan saran tanpa batas.</p>
            <Link href="/login" className="mt-2 inline-block font-medium text-primary hover:underline">
              Masuk atau daftar →
            </Link>
          </div>
        ) : (
          <>
            {messages.length > 0 && (
              <div ref={listRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1" aria-live="polite">
                {messages.map((m, i) =>
                  m.role === "user" ? (
                    <p key={i} className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm bg-primary px-3 py-2 text-[13px] text-primary-foreground">
                      {m.text}
                    </p>
                  ) : m.role === "ai" ? (
                    <div key={i} className="max-w-[92%] rounded-2xl rounded-bl-sm bg-muted px-3 py-2.5 text-[13px] leading-relaxed">
                      <p className="whitespace-pre-line">{m.text}</p>
                      {m.basis.length > 0 && (
                        <p className="mt-2 flex flex-wrap gap-1 text-[11px] text-muted-foreground">
                          <span>Berdasarkan:</span>
                          {m.basis.map((b) => (
                            <span key={b} className="rounded bg-card px-1.5 py-px">
                              {b}
                            </span>
                          ))}
                        </p>
                      )}
                    </div>
                  ) : (
                    <p key={i} role="alert" className="max-w-[92%] rounded-2xl bg-down-soft px-3 py-2 text-[13px] text-down">
                      {m.text}
                      {m.login && (
                        <Link href="/login" className="ml-1 font-medium underline">
                          Masuk
                        </Link>
                      )}
                    </p>
                  ),
                )}
                {pending && (
                  <p className="flex items-center gap-2 text-[13px] text-muted-foreground">
                    <LoaderCircle className="size-4 animate-spin" aria-hidden /> AI sedang membaca data {symbol}…
                  </p>
                )}
              </div>
            )}

            {presets.length > 0 && (
              <div className={cn("flex flex-wrap gap-2", messages.length > 0 && "max-h-24 overflow-y-auto")} aria-label="Pertanyaan saran">
                {presets.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    disabled={pending}
                    onClick={() => void ask(p.text(symbol), p.id)}
                    className="min-h-8 rounded-full border px-3 text-xs font-medium text-foreground/80 transition-colors hover:border-primary/50 hover:bg-muted disabled:opacity-50"
                  >
                    {p.text(symbol)}
                  </button>
                ))}
              </div>
            )}

            <form onSubmit={submit} className="flex items-end gap-2">
              <label htmlFor="ask-ai-input" className="sr-only">
                Pertanyaan untuk AI
              </label>
              <textarea
                ref={inputRef}
                id="ask-ai-input"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={onKey}
                maxLength={QUESTION_MAX}
                rows={2}
                placeholder={`Contoh: kenapa laba ${symbol} turun tapi harganya naik?`}
                className="min-h-11 flex-1 resize-none rounded-lg border bg-card px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              />
              <button
                type="submit"
                disabled={pending || input.trim().length < 3}
                aria-label="Kirim pertanyaan"
                className={cn("grid size-11 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground transition-opacity disabled:opacity-40")}
              >
                <SendHorizontal className="size-4" aria-hidden />
              </button>
            </form>
          </>
        )}
      </div>

      <p className="border-t px-4 py-2.5 text-[11px] leading-relaxed text-muted-foreground">
        {quota ? `Sisa ${quota.remaining} dari ${quota.limit} pertanyaan bebas hari ini · ` : ""}
        Jawaban dari data penutupan terakhir dan bisa keliru — cocokkan dengan angka di halaman. AI tidak memberi rekomendasi jual/beli atau target harga.
      </p>
    </>
  );
}
