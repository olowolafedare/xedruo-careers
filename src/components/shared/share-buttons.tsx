"use client";

import { useState } from "react";
import { Share2, MessageSquare, Copy, Check } from "lucide-react";

interface ShareButtonsProps {
  jobTitle: string;
  companyName: string;
  jobUrl: string;
  description?: string;
}

export function ShareButtons({ jobTitle, companyName, jobUrl, description }: ShareButtonsProps) {
  const [copied, setCopied] = useState(false);
  const [whatsappOpened, setWhatsappOpened] = useState(false);

  const shareText = `${jobTitle} at ${companyName}\n\n${jobUrl}`;

  async function copyToClipboard() {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      const textArea = document.createElement("textarea");
      textArea.value = shareText;
      document.body.appendChild(textArea);
      textArea.select();
      document.execCommand("copy");
      document.body.removeChild(textArea);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }

  function shareViaWhatsApp() {
    const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
    window.open(whatsappUrl, "_blank", "noopener,noreferrer");
    setWhatsappOpened(true);
    setTimeout(() => setWhatsappOpened(false), 2000);
  }

  async function shareViaWebShare() {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${jobTitle} at ${companyName}`,
          text: description ? `${description}\n\n${jobUrl}` : shareText,
          url: jobUrl,
        });
        return;
      } catch {
      }
    }
    await copyToClipboard();
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={shareViaWhatsApp}
        className="inline-flex items-center gap-1.5 rounded-xl bg-green-50 px-3 py-2 text-sm font-semibold text-green-700 transition hover:bg-green-100"
        aria-label="Share on WhatsApp"
      >
        <MessageSquare size={16} />
        <span>WhatsApp</span>
        {whatsappOpened && <Check size={14} className="text-green-600" />}
      </button>

      <button
        type="button"
        onClick={copyToClipboard}
        className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm font-semibold text-[#0B1B3D] transition hover:bg-[#F8FAFF]"
        aria-label="Copy link"
      >
        <Copy size={16} />
        <span>{copied ? "Copied!" : "Copy link"}</span>
        {copied && <Check size={14} className="text-[#1746D1]" />}
      </button>

      <button
        type="button"
        onClick={shareViaWebShare}
        className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm font-semibold text-[#0B1B3D] transition hover:bg-[#F8FAFF]"
        aria-label="Share"
      >
        <Share2 size={16} />
        <span>Share</span>
      </button>
    </div>
  );
}

export function WhatsAppShareButton({ jobTitle, companyName, jobUrl }: ShareButtonsProps) {
  const [whatsappOpened, setWhatsappOpened] = useState(false);

  const shareText = `${jobTitle} at ${companyName}\n\n${jobUrl}`;

  function shareViaWhatsApp() {
    const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
    window.open(whatsappUrl, "_blank", "noopener,noreferrer");
    setWhatsappOpened(true);
    setTimeout(() => setWhatsappOpened(false), 2000);
  }

  return (
    <button
      type="button"
      onClick={shareViaWhatsApp}
      className="inline-flex items-center gap-1.5 rounded-xl bg-green-50 px-3 py-2 text-sm font-semibold text-green-700 transition hover:bg-green-100"
      aria-label="Share on WhatsApp"
    >
      <MessageSquare size={16} />
      <span>Share on WhatsApp</span>
      {whatsappOpened && <Check size={14} className="text-green-600" />}
    </button>
  );
}