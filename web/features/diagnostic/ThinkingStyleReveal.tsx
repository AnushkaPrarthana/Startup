'use client';

interface ThinkingStyleRevealProps {
  archetype: string;
  confidence: number;
  distribution: Record<string, number>;
  archetypeProfile: {
    name: string;
    emoji: string;
    tagline: string;
    description: string;
    how_aethered_adapts: string;
    famous_analogy_thinkers?: string[];
    famous_math_thinkers?: string[];
    famous_systems_thinkers?: string[];
    famous_code_thinkers?: string[];
    famous_experimental_thinkers?: string[];
  };
  assignedTrack: string;
  onContinue: () => void;
}

export default function ThinkingStyleReveal({
  archetype,
  confidence,
  distribution,
  archetypeProfile,
  assignedTrack,
  onContinue,
}: ThinkingStyleRevealProps) {
  
  // ── Helpers ────────────────────────────────────────────────────────────────
  
  const getFamousThinkers = (): string[] | undefined => {
    switch (archetype) {
      case 'analogy':
        return archetypeProfile.famous_analogy_thinkers;
      case 'math':
        return archetypeProfile.famous_math_thinkers;
      case 'systems':
        return archetypeProfile.famous_systems_thinkers;
      case 'code':
        return archetypeProfile.famous_code_thinkers;
      case 'trial_error':
        return archetypeProfile.famous_experimental_thinkers;
      default:
        return undefined;
    }
  };

  const famousThinkers = getFamousThinkers();

  // Confidence color matching configuration
  let confidenceColor = 'bg-gray-300';
  let confidenceTextColor = 'text-gray-500';
  let confidenceBg = 'bg-gray-50';
  if (confidence >= 0.75) {
    confidenceColor = 'bg-emerald-500';
    confidenceTextColor = 'text-emerald-600';
    confidenceBg = 'bg-emerald-50';
  } else if (confidence >= 0.55) {
    confidenceColor = 'bg-blue-600';
    confidenceTextColor = 'text-blue-600';
    confidenceBg = 'bg-blue-50';
  }

  // Label configuration for style distribution
  const labelMap: Record<string, string> = {
    analogy: 'Analogy',
    math: 'Mathematical',
    systems: 'Systems',
    code: 'Code-First',
    trial_error: 'Experimental',
  };

  // Track descriptions matching config
  const trackInfo: Record<string, { badge: string; desc: string; colorClass: string }> = {
    beginner: {
      badge: 'Beginner Track 🌱',
      colorClass: 'bg-emerald-50 text-emerald-700 border-emerald-100',
      desc: 'Optimized for deep conceptual grasp and foundational learning. Concepts are introduced with interactive analogies and physical comparisons.',
    },
    coder: {
      badge: 'Coder Track ⚡',
      colorClass: 'bg-amber-50 text-amber-700 border-amber-100',
      desc: 'Optimized for builder-first learners. Explanations focus on scratch Python code and parameter updates alongside mathematical formulas.',
    },
    cs: {
      badge: 'CS Track 🎓',
      colorClass: 'bg-indigo-50 text-indigo-700 border-indigo-100',
      desc: 'Optimized for systems engineering depth. Explanations focus on pipelines, operational structures, and modular architectural topologies.',
    },
  };

  const track = trackInfo[assignedTrack] || trackInfo.beginner;

  return (
    <div className="min-h-screen bg-gray-50 py-16 px-4">
      {/* Self-contained CSS for staggered animations */}
      <style>{`
        @keyframes revealFadeIn {
          from {
            opacity: 0;
            transform: translateY(16px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
        .reveal-section {
          opacity: 0;
          animation: revealFadeIn 0.8s cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }
      `}</style>

      <div className="max-w-lg mx-auto space-y-8 flex flex-col justify-center">
        
        {/* 1. Animated Reveal Header */}
        <header className="reveal-section text-center space-y-3" style={{ animationDelay: '0.1s' }}>
          <div className="text-7xl select-none filter drop-shadow-sm mb-1">
            {archetypeProfile.emoji}
          </div>
          <p className="text-gray-400 font-semibold tracking-widest text-xs uppercase">
            You are a...
          </p>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-gray-900 tracking-tight">
            {archetypeProfile.name}
          </h1>
        </header>

        {/* 2. Confidence Bar */}
        <section className="reveal-section bg-white rounded-2xl p-5 border border-gray-100 shadow-sm space-y-3" style={{ animationDelay: '0.4s' }}>
          <div className="flex justify-between items-center text-xs">
            <span className="font-semibold text-gray-400 uppercase tracking-wider">Style match strength</span>
            <span className={`px-2 py-0.5 rounded-full font-bold ${confidenceBg} ${confidenceTextColor}`}>
              {Math.round(confidence * 100)}% match
            </span>
          </div>
          <div className="w-full bg-gray-100 rounded-full h-2">
            <div 
              className={`h-full rounded-full transition-all duration-1000 ${confidenceColor}`}
              style={{ width: `${confidence * 100}%` }}
            />
          </div>
        </section>

        {/* 3. Tagline */}
        <section className="reveal-section text-center px-4" style={{ animationDelay: '0.7s' }}>
          <p className="text-lg font-medium text-gray-500 italic leading-relaxed">
            "{archetypeProfile.tagline}"
          </p>
        </section>

        {/* 4. Description Card + 6. Famous Thinkers */}
        <section className="reveal-section bg-white rounded-2xl p-6 sm:p-8 border border-gray-100 shadow-sm space-y-6" style={{ animationDelay: '1.0s' }}>
          <div className="space-y-3">
            <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider">
              What this means for how you learn
            </h3>
            <p className="text-gray-700 text-lg leading-relaxed font-serif">
              {archetypeProfile.description}
            </p>
          </div>

          {famousThinkers && famousThinkers.length > 0 && (
            <div className="pt-4 border-t border-gray-50">
              <p className="text-xs text-gray-400 font-medium">
                You think like: <span className="text-gray-600 font-semibold">{famousThinkers.join(', ')}</span>
              </p>
            </div>
          )}
        </section>

        {/* 5. How AetherED Adapts Card */}
        <section className="reveal-section bg-gradient-to-tr from-blue-50/50 to-indigo-50/50 border border-blue-100/50 rounded-2xl p-6 sm:p-8 shadow-sm space-y-3" style={{ animationDelay: '1.3s' }}>
          <h3 className="text-xs font-semibold text-blue-500 uppercase tracking-wider">
            How AetherED will teach you
          </h3>
          <p className="text-gray-800 text-base leading-relaxed font-medium">
            {archetypeProfile.how_aethered_adapts}
          </p>
        </section>

        {/* 7. Distribution Bar Chart */}
        <section className="reveal-section bg-white rounded-2xl p-6 sm:p-8 border border-gray-100 shadow-sm space-y-5" style={{ animationDelay: '1.6s' }}>
          <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider">
            Your thinking style breakdown
          </h3>
          <div className="space-y-4">
            {Object.entries(distribution).map(([key, val]) => {
              const isDominant = key === archetype;
              const formattedLabel = labelMap[key] || key;
              return (
                <div key={key} className="space-y-1">
                  <div className="flex justify-between text-xs font-medium">
                    <span className={isDominant ? 'text-blue-600 font-bold' : 'text-gray-500'}>
                      {formattedLabel} {isDominant && '★'}
                    </span>
                    <span className={isDominant ? 'text-blue-600 font-bold' : 'text-gray-400'}>
                      {Math.round(val * 100)}%
                    </span>
                  </div>
                  <div className="w-full bg-gray-50 rounded-full h-2">
                    <div 
                      className={`h-full rounded-full transition-all duration-1000 ${
                        isDominant ? 'bg-blue-600' : 'bg-gray-200'
                      }`}
                      style={{ width: `${val * 100}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* 8. Assigned Track Badge */}
        <section className="reveal-section bg-white rounded-2xl p-6 border border-gray-100 shadow-sm flex flex-col sm:flex-row items-start gap-4" style={{ animationDelay: '1.9s' }}>
          <div className={`px-3 py-1.5 rounded-full border text-xs font-bold whitespace-nowrap ${track.colorClass}`}>
            {track.badge}
          </div>
          <div className="space-y-1">
            <h4 className="text-sm font-bold text-gray-900">Assigned Curriculum Track</h4>
            <p className="text-xs text-gray-500 leading-relaxed">
              {track.desc}
            </p>
          </div>
        </section>

        {/* 9. CTA Button */}
        <section className="reveal-section pt-4" style={{ animationDelay: '2.2s' }}>
          <button
            onClick={onContinue}
            className="w-full py-4 bg-gradient-to-tr from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-bold rounded-xl shadow-lg shadow-blue-100 hover:shadow-blue-200 transition-all hover:scale-[1.01] active:scale-95 flex items-center justify-center gap-2 focus:outline-none focus:ring-4 focus:ring-blue-200"
          >
            Start Learning
            <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5 21 12m0 0-7.5 7.5M21 12H3" />
            </svg>
          </button>
        </section>

      </div>
    </div>
  );
}
