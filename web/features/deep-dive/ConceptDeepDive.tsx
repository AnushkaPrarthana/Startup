'use client';

import { useEffect, useRef, useState } from 'react';
import ReactMarkdown, { type Components } from 'react-markdown';
import remarkMath from 'remark-math';
import remarkGfm from 'remark-gfm';
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css';
import { Search, Sparkles, Calculator, Map, Info, AlertTriangle } from 'lucide-react';
import {
  type DeepDiveStyle,
  getDeepDiveForConcept,
  type DeepDiveRouterResult,
} from '@/server/services/deep-dive/deep-dive-router.service';
import { Card } from '@/web/components/ui/card';
import { Tabs, TabsList, TabsTrigger } from '@/web/components/ui/tabs';

interface ConceptDeepDiveProps {
  conceptId: string;
  recommendedStyle: DeepDiveStyle;
}

// ─── Markdown renderer ───────────────────────────────────────────────────────
// Custom element map so the rendered Markdown inherits the design system rather
// than raw browser defaults. Math ($…$ / $$…$$) is parsed by remark-math and
// typeset by rehype-katex (KaTeX CSS imported above).

const markdownComponents: Components = {
  h1: ({ children }) => (
    <h3 className="mt-6 mb-3 text-title font-heading text-foreground">{children}</h3>
  ),
  h2: ({ children }) => (
    <h4 className="mt-5 mb-2 text-subtitle font-heading text-foreground">{children}</h4>
  ),
  h3: ({ children }) => (
    <h5 className="mt-4 mb-2 text-body font-semibold text-foreground">{children}</h5>
  ),
  p: ({ children }) => (
    <p className="text-body leading-relaxed text-foreground/90">{children}</p>
  ),
  ul: ({ children }) => (
    <ul className="ml-1 list-disc space-y-2 pl-5 text-body leading-relaxed text-foreground/90 marker:text-primary">
      {children}
    </ul>
  ),
  ol: ({ children }) => (
    <ol className="ml-1 list-decimal space-y-2 pl-5 text-body leading-relaxed text-foreground/90 marker:font-semibold marker:text-primary">
      {children}
    </ol>
  ),
  li: ({ children }) => <li className="pl-1">{children}</li>,
  strong: ({ children }) => (
    <strong className="font-semibold text-foreground">{children}</strong>
  ),
  em: ({ children }) => <em className="italic">{children}</em>,
  blockquote: ({ children }) => (
    <blockquote className="border-l-2 border-primary/50 bg-primary/5 py-1 pl-4 text-foreground/80 italic">
      {children}
    </blockquote>
  ),
  a: ({ children, href }) => (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="text-primary underline underline-offset-2 hover:opacity-80"
    >
      {children}
    </a>
  ),
  code: ({ children }) => (
    <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[0.85em] text-foreground">
      {children}
    </code>
  ),
  hr: () => <hr className="my-4 border-border" />,
};

function MarkdownContent({ content }: { content: string }) {
  return (
    <div className="space-y-4">
      <ReactMarkdown
        remarkPlugins={[remarkMath, remarkGfm]}
        rehypePlugins={[rehypeKatex]}
        components={markdownComponents}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}

// ─── Mermaid diagram ─────────────────────────────────────────────────────────
// Mermaid is heavy and DOM-dependent, so it is imported dynamically inside the
// effect (kept out of the initial bundle and off the server). Bad syntax falls
// back to the raw specification instead of blowing up the panel.

// Module-level sequence guarantees a unique render id per invocation, so
// Strict Mode's double-effect (or rapid tab switches) can't collide on a
// shared DOM node inside Mermaid.
let mermaidRenderSeq = 0;

function MermaidDiagram({ code, cacheKey }: { code: string; cacheKey: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setReady(false);
    setFailed(false);

    async function render() {
      try {
        const mermaid = (await import('mermaid')).default;
        mermaid.initialize({
          startOnLoad: false,
          theme: 'dark',
          securityLevel: 'strict',
          fontFamily: 'inherit',
        });

        // Validate first so malformed diagrams throw before we touch the DOM.
        await mermaid.parse(code);

        const renderId = `mermaid-${(mermaidRenderSeq += 1)}`;
        const { svg } = await mermaid.render(renderId, code);

        if (!cancelled && containerRef.current) {
          containerRef.current.innerHTML = svg;
          setReady(true);
        }
      } catch (err) {
        console.error('Mermaid render failed:', err);
        if (!cancelled) setFailed(true);
      }
    }

    render();
    return () => {
      cancelled = true;
    };
    // cacheKey changes whenever the concept or tab (and thus the code) changes.
  }, [code, cacheKey]);

  if (failed) {
    return (
      <div className="overflow-x-auto rounded-lg border border-border bg-neutral-950 p-5">
        <div className="mb-2 flex items-center gap-1.5 text-caption text-amber-400">
          <AlertTriangle className="size-3.5" />
          Could not render the diagram — showing its specification instead.
        </div>
        <pre className="whitespace-pre text-mono leading-relaxed text-neutral-200">
          {code}
        </pre>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-neutral-800 bg-neutral-950 p-5">
      {!ready && (
        <div className="animate-pulse py-8 text-center text-caption text-neutral-500">
          Rendering diagram…
        </div>
      )}
      <div
        ref={containerRef}
        className="mermaid-surface flex justify-center [&_svg]:h-auto [&_svg]:max-w-full"
        style={{ display: ready ? 'flex' : 'none' }}
      />
    </div>
  );
}

// ─── Main component ──────────────────────────────────────────────────────────

export default function ConceptDeepDive({
  conceptId,
  recommendedStyle,
}: ConceptDeepDiveProps) {
  const [activeTab, setActiveTab] = useState<DeepDiveStyle>(recommendedStyle);
  const [data, setData] = useState<DeepDiveRouterResult | null>(null);

  // Keep the active tab aligned if the recommended style changes (e.g. the
  // student's diagnosed thinking style updates between visits).
  useEffect(() => {
    setActiveTab(recommendedStyle);
  }, [recommendedStyle]);

  // Load deep dive data when the concept or the selected tab changes.
  useEffect(() => {
    setData(getDeepDiveForConcept(conceptId, activeTab));
  }, [conceptId, activeTab]);

  return (
    <Card className="mt-8 p-6 sm:p-8">
      {/* Header */}
      <div className="mb-6 flex flex-col justify-between gap-4 border-b border-border pb-6 sm:flex-row sm:items-center">
        <div>
          <h2 className="flex items-center gap-2 text-h3 font-heading text-foreground">
            <Search className="size-5 text-muted-foreground" /> Deep Dive Exploration
          </h2>
          <p className="mt-1 text-caption text-muted-foreground">
            Explore alternative explanations, mathematical representations, and conceptual flowcharts.
          </p>
        </div>

        <Tabs
          value={activeTab}
          onValueChange={(value) => setActiveTab(value as DeepDiveStyle)}
          className="self-start sm:self-center"
        >
          <TabsList>
            <TabsTrigger value="analogy_first" className="gap-1.5">
              <Sparkles className="size-3.5" /> Real-World Story
              {recommendedStyle === 'analogy_first' && (
                <span
                  className="size-1.5 rounded-full bg-accent-500"
                  title="Recommended for your style"
                />
              )}
            </TabsTrigger>
            <TabsTrigger value="math_first" className="gap-1.5">
              <Calculator className="size-3.5" /> Math First
              {recommendedStyle === 'math_first' && (
                <span
                  className="size-1.5 rounded-full bg-accent-500"
                  title="Recommended for your style"
                />
              )}
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {data ? (
        <div className="space-y-8">
          {/* Title & prose */}
          <div>
            <h3 className="mb-3 flex items-center gap-2 text-title font-heading text-foreground">
              <span className="h-6 w-1.5 rounded-full bg-primary" />
              {data.title}
            </h3>

            <div className="rounded-lg border border-border bg-muted/30 p-5">
              <MarkdownContent content={data.content} />
            </div>
          </div>

          {/* Flowchart */}
          {data.flowchart_mermaid && (
            <div>
              <h4 className="mb-3 flex items-center gap-2 text-label uppercase tracking-wider text-muted-foreground">
                <Map className="size-4" /> Conceptual Flowchart
              </h4>

              <MermaidDiagram
                code={data.flowchart_mermaid}
                cacheKey={`${conceptId}:${activeTab}`}
              />

              <p className="mt-2 flex items-center gap-1 text-caption text-muted-foreground italic">
                <Info className="size-3.5" />
                Rendered from a Mermaid specification tailored to this concept.
              </p>
            </div>
          )}
        </div>
      ) : (
        <div className="animate-pulse py-12 text-center text-caption text-muted-foreground">
          Loading deep dive content...
        </div>
      )}
    </Card>
  );
}
