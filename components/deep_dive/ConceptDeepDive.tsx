'use client';

import { useState, useEffect } from 'react';
import {
  type DeepDiveStyle,
  getDeepDiveForConcept,
  type DeepDiveRouterResult,
} from '@/lib/deep_dive/deepDiveRouter';

interface ConceptDeepDiveProps {
  conceptId: string;
  recommendedStyle: DeepDiveStyle;
}

export default function ConceptDeepDive({
  conceptId,
  recommendedStyle,
}: ConceptDeepDiveProps) {
  const [activeTab, setActiveTab] = useState<DeepDiveStyle>(recommendedStyle);
  const [data, setData] = useState<DeepDiveRouterResult | null>(null);

  // Load deep dive data when tab changes
  useEffect(() => {
    const res = getDeepDiveForConcept(conceptId, activeTab);
    setData(res);
  }, [conceptId, activeTab]);

  return (
    <>
      <style>{`
        .deep-dive-container {
          background: rgba(255, 255, 255, 0.7);
          backdrop-filter: blur(12px);
          border: 1px solid rgba(226, 232, 240, 0.8);
          transition: all 0.3s ease;
        }
        .deep-dive-container:hover {
          box-shadow: 0 12px 30px -10px rgba(0, 0, 0, 0.04);
        }
        .deep-dive-tab {
          transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
        }
        .deep-dive-tab:hover:not(.active) {
          background-color: #f8fafc;
          color: #1e293b;
        }
        .flowchart-container {
          background-color: #0f172a;
          color: #f8fafc;
          font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        }
      `}</style>

      <div className="deep-dive-container rounded-2xl p-6 sm:p-8 mt-8">
        
        {/* Header Section */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-100 pb-6 mb-6">
          <div>
            <h2 className="text-xl font-extrabold text-gray-900 tracking-tight flex items-center gap-2">
              <span>🔍</span> Deep Dive Exploration
            </h2>
            <p className="text-sm text-gray-500 mt-1">
              Explore alternative explanations, mathematical representations, and conceptual flowcharts.
            </p>
          </div>

          {/* Toggle Tabs */}
          <div className="flex bg-gray-100/80 p-1.5 rounded-xl self-start sm:self-center border border-gray-200/50">
            <button
              onClick={() => setActiveTab('analogy_first')}
              className={`deep-dive-tab px-4 py-2 text-xs font-bold rounded-lg flex items-center gap-1.5 transition-all
                ${activeTab === 'analogy_first'
                  ? 'bg-white text-blue-600 shadow-sm active'
                  : 'text-gray-500'
                }
              `}
            >
              <span>⭐</span> Real-World Story
              {recommendedStyle === 'analogy_first' && (
                <span className="w-1.5 h-1.5 rounded-full bg-blue-500" title="Recommended for your style" />
              )}
            </button>
            <button
              onClick={() => setActiveTab('math_first')}
              className={`deep-dive-tab px-4 py-2 text-xs font-bold rounded-lg flex items-center gap-1.5 transition-all
                ${activeTab === 'math_first'
                  ? 'bg-white text-blue-600 shadow-sm active'
                  : 'text-gray-500'
                }
              `}
            >
              <span>📐</span> Math First
              {recommendedStyle === 'math_first' && (
                <span className="w-1.5 h-1.5 rounded-full bg-blue-500" title="Recommended for your style" />
              )}
            </button>
          </div>
        </div>

        {data ? (
          <div className="space-y-8 animate-fadeIn">
            {/* Title & Prose content */}
            <div>
              <h3 className="text-lg font-bold text-gray-900 mb-3 flex items-center gap-2">
                <span className="w-1.5 h-6 bg-blue-600 rounded-full" />
                {data.title}
              </h3>
              
              <div className="text-gray-600 text-sm sm:text-base leading-relaxed space-y-4 whitespace-pre-line bg-slate-50/50 p-5 rounded-xl border border-slate-100">
                {data.content}
              </div>
            </div>

            {/* Flowchart Section */}
            {data.flowchart_mermaid && (
              <div>
                <h4 className="text-sm font-bold text-gray-800 uppercase tracking-wider mb-3 flex items-center gap-2">
                  <span>🗺️</span> Conceptual Flowchart
                </h4>
                
                <div className="flowchart-container rounded-xl p-5 overflow-x-auto text-xs leading-relaxed border border-slate-800 shadow-inner">
                  <div className="text-blue-400 font-semibold mb-2 select-none">// Flow Diagram Specification</div>
                  <pre className="whitespace-pre">{data.flowchart_mermaid}</pre>
                </div>
                
                <p className="text-xs text-gray-400 mt-2 italic flex items-center gap-1">
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  Diagram represented in Mermaid syntax. Copy details above to view in any Mermaid visualization tool.
                </p>
              </div>
            )}
          </div>
        ) : (
          <div className="py-12 text-center text-gray-400 text-sm animate-pulse">
            Loading deep dive content...
          </div>
        )}

      </div>
    </>
  );
}
