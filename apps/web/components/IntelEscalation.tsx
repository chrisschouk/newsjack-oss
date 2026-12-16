"use client";

import { useState } from "react";
import { Clock, Users, ArrowRight, X } from "lucide-react";

interface TapEscalationProps {
  /** What triggered the escalation - determines copy variant */
  trigger: "pitch_intent" | "find_contacts" | "music_topic" | "culture_topic";
  /** Optional callback when dismissed */
  onDismiss?: () => void;
  /** Optional custom class */
  className?: string;
}

/**
 * Total Audio Promo cross-sell for NewsJack.
 *
 * Displays contextually when the user signals execution intent:
 * - Clicks "How do I pitch this?"
 * - Clicks "Who should I send this to?"
 * - Selects a music/entertainment/culture topic
 *
 * Remains hidden for pure browsing/discovery behaviour. Uses TAP's cyan accent
 * (not NewsJack red) to read clearly as a sister product, not a NewsJack panel.
 */
export function IntelEscalation({
  trigger,
  onDismiss,
  className = "",
}: TapEscalationProps) {
  const [isDismissed, setDismissed] = useState(false);

  if (isDismissed) return null;

  const handleDismiss = () => {
    setDismissed(true);
    onDismiss?.();
  };

  // Copy variants based on trigger
  const copy = {
    pitch_intent: {
      badge: "From angle to action",
      headline:
        "Finding the angle is the easy part. Knowing who'll care — and whether they'll trust you to send it — is harder.",
      subtext:
        "Total Audio Promo matches your angle to journalists who've covered similar stories — with relationship and reputation context.",
      cta: "Find the right contacts",
    },
    find_contacts: {
      badge: "Beyond discovery",
      headline:
        "You've found the story. Now find the people who can run it — safely.",
      subtext:
        "Total Audio Promo shows who covers this beat, how they respond, and whether your relationship is warm or cold.",
      cta: "Find the right contacts",
    },
    music_topic: {
      badge: "Music PR context",
      headline:
        "This story has music angles. Want to know who'll actually cover it?",
      subtext:
        "Total Audio Promo tracks music journalists, bloggers and playlist curators — with response history.",
      cta: "See music contacts",
    },
    culture_topic: {
      badge: "Culture & lifestyle",
      headline:
        "Culture stories need the right placement. Total Audio Promo knows who covers what.",
      subtext:
        "Find journalists and editors who specialise in lifestyle, culture and entertainment coverage.",
      cta: "Explore contacts",
    },
  };

  const content = copy[trigger];

  return (
    <div
      className={`relative rounded-2xl border border-cyan-500/20 bg-gradient-to-br from-cyan-500/5 to-teal-500/5 p-6 ${className}`}
    >
      {/* Gradient top accent */}
      <div className="absolute top-0 left-0 right-0 h-0.5 bg-gradient-to-r from-cyan-500 to-teal-500 rounded-t-2xl" />

      {/* Dismiss button */}
      <button
        onClick={handleDismiss}
        className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-500 hover:text-slate-300 hover:bg-white/5 transition-colors"
        aria-label="Dismiss"
      >
        <X className="w-4 h-4" />
      </button>

      <div className="flex flex-col gap-4 max-w-xl">
        {/* Badge */}
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-cyan-400">
          <Clock className="w-3.5 h-3.5" />
          {content.badge}
        </div>

        {/* Headline */}
        <h4 className="text-lg font-semibold text-white leading-snug pr-8">
          {content.headline}
        </h4>

        {/* Subtext */}
        <p className="text-sm text-slate-400 leading-relaxed">
          {content.subtext}
        </p>

        {/* CTA */}
        <a
          href="https://totalaudiopromo.com?ref=newsjack"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 w-fit px-5 py-2.5 bg-gradient-to-r from-cyan-500 to-teal-500 text-white text-sm font-semibold rounded-full hover:from-cyan-400 hover:to-teal-400 transition-all hover:-translate-y-0.5 hover:shadow-lg hover:shadow-cyan-500/25"
        >
          <Users className="w-4 h-4" />
          {content.cta}
          <ArrowRight className="w-4 h-4" />
        </a>
      </div>
    </div>
  );
}

/**
 * Soft mention variant for footer placement.
 * Used when the topic is adjacent (music/culture) but the user hasn't shown
 * execution intent.
 */
export function IntelSoftMention({ className = "" }: { className?: string }) {
  return (
    <div
      className={`flex items-center gap-3 text-sm text-slate-500 ${className}`}
    >
      <div className="w-6 h-6 rounded bg-gradient-to-br from-cyan-500/20 to-teal-500/20 border border-cyan-500/20 flex items-center justify-center">
        <Users className="w-3.5 h-3.5 text-cyan-400" />
      </div>
      <span>
        Need to pitch this story?{" "}
        <a
          href="https://totalaudiopromo.com?ref=newsjack-soft"
          target="_blank"
          rel="noopener noreferrer"
          className="text-cyan-400 hover:text-cyan-300 transition-colors"
        >
          Total Audio Promo finds the right contacts
        </a>
      </span>
    </div>
  );
}
