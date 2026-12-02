import {
  useState,
  Suspense,
  useRef,
  useEffect,
  useMemo,
  useCallback,
  Component,
  type ReactNode,
} from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import {
  Stars,
  Html,
  useProgress,
  useGLTF,
  Environment,
  OrbitControls,
  Center,
  Line,
  Sphere,
} from '@react-three/drei';
import { EffectComposer, Bloom, Glitch } from '@react-three/postprocessing';
import { GlitchMode } from 'postprocessing';
import * as THREE from 'three';
import gsap from 'gsap';

// ==========================================
// TYPES
// ==========================================

type ProjectCategory = 'Detection & SOC' | 'Systems & Cloud' | 'Infra & CTF';

interface ProjectBlade {
  id: string;
  name: string;
  tagline?: string;
  badge: string;
  category: ProjectCategory;
  featured?: boolean;
  title: string;
  description: string;
  highlights?: string[];
  stack: string[];
  link?: string;
  linkLabel?: string;
}

interface Competency {
  area: string;
  detail: string;
}

interface Project {
  id: string;
  title: string;
  tagline?: string;
  description: string;
  competencies?: Competency[];
  stack: string[];
  position: [number, number, number];
  label: string;
  color: string;
  link?: string;
  writeupsLink?: string;
  isContact?: boolean;
  hidden?: boolean;
  blades?: ProjectBlade[];
}

type Phase = 'decrypting' | 'booting' | 'transition' | 'main';

// ==========================================
// ENV / A11Y HELPERS
// ==========================================

const prefersReducedMotion =
  typeof window !== 'undefined' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function isWebGLAvailable() {
  try {
    const canvas = document.createElement('canvas');
    return !!(
      window.WebGLRenderingContext &&
      (canvas.getContext('webgl') || canvas.getContext('experimental-webgl'))
    );
  } catch {
    return false;
  }
}

function cameraDistanceForAspect(aspect: number) {
  if (aspect < 0.55) return 36; // Mobile portrait (e.g. 9:19.5, 9:16) — pulls camera back so all racks fit with generous margins
  if (aspect < 0.85) return 30; // Small tablets / foldable screens
  if (aspect < 1.2) return 26;
  return 22; // Wide desktop
}

function screenRelativeWorldPosition(
  camera: THREE.Camera,
  ndcX: number,
  ndcY: number,
  distance: number,
) {
  const pointOnRay = new THREE.Vector3(ndcX, ndcY, 0.5).unproject(camera);
  const direction = pointOnRay.sub(camera.position).normalize();
  return camera.position.clone().add(direction.multiplyScalar(distance));
}

// ==========================================
// ERROR BOUNDARY
// ==========================================

class SceneErrorBoundary extends Component<
  { children: ReactNode; fallback: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch(error: unknown) {
    console.error('[3D scene failed to render]', error);
  }
  render() {
    return this.state.hasError ? this.props.fallback : this.props.children;
  }
}

// ==========================================
// ICONOGRAPHY (1.5px stroke, monochrome, restrained)
// ==========================================

function IconProject({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <rect x="2" y="3" width="20" height="6" rx="1.5" />
      <rect x="2" y="15" width="20" height="6" rx="1.5" />
      <circle cx="6" cy="6" r="0.75" fill="currentColor" />
      <circle cx="6" cy="18" r="0.75" fill="currentColor" />
      <line x1="10" y1="6" x2="18" y2="6" />
      <line x1="10" y1="18" x2="18" y2="18" />
    </svg>
  );
}

function IconUser({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="8" r="4" />
      <path d="M4 20c0-4 4-6 8-6s8 2 8 6" />
    </svg>
  );
}

function IconSignal({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4.93 19.07A10 10 0 0 1 19.07 4.93" />
      <path d="M7.76 16.24A6 6 0 0 1 16.24 7.76" />
      <circle cx="12" cy="12" r="2" fill="currentColor" />
    </svg>
  );
}

function IconShield({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
    </svg>
  );
}

function IconGithub({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor">
      <path fillRule="evenodd" clipRule="evenodd" d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" />
    </svg>
  );
}

function IconLinkedin({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor">
      <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.46 8.76a1.6 1.6 0 1 0 0-3.2 1.6 1.6 0 0 0 0 3.2m1.4 9.74v-8.37H5.06v8.37h2.8z" />
    </svg>
  );
}

function IconMail({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <rect x="2" y="4" width="20" height="16" rx="2" />
      <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
    </svg>
  );
}

function IconArrowUpRight({ className = 'w-3.5 h-3.5' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <line x1="7" y1="17" x2="17" y2="7" />
      <polyline points="7 7 17 7 17 17" />
    </svg>
  );
}

function IconClose({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  );
}

function IconChevronDown({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="6 9 12 15 18 9" />
    </svg>
  );
}

function IconCopy({ className = 'w-3.5 h-3.5' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  );
}

function IconCheck({ className = 'w-3.5 h-3.5' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

// ==========================================
// PROJECT SUMMARY (Fallback/A11y)
// ==========================================

function ProjectsSummary({
  projects,
  variant,
}: {
  projects: Record<string, Project>;
  variant: 'hidden' | 'visible';
}) {
  const wrapperClass =
    variant === 'hidden'
      ? 'sr-only'
      : 'w-full h-full overflow-y-auto select-text p-5 sm:p-10 max-w-3xl mx-auto text-[#EDEBE6] font-sans';

  const visibleSections = Object.values(projects).filter((p) => !p.hidden);

  return (
    <div className={wrapperClass} aria-hidden={variant === 'hidden' ? undefined : false}>
      <h1 className="text-xl sm:text-2xl font-semibold text-[#EDEBE6] mb-1 tracking-tight">Oumnih Abdelkafi</h1>
      <p className="text-xs font-mono text-[#8C8E93] mb-8">
        {variant === 'visible'
          ? 'Cybersecurity Engineering — ENSAO \'29 · Text fallback mode (WebGL unavailable)'
          : 'Cybersecurity Engineering portfolio — full structured summary for assistive technology and search engines.'}
      </p>
      {visibleSections.map((p) => (
        <section key={p.id} className="mb-8 pb-8 border-b border-[#EDEBE6]/10">
          <h2 className="text-base sm:text-lg font-semibold text-[#EDEBE6]">{p.title}</h2>
          <p className="text-sm text-[#8C8E93] mt-1.5 mb-4 leading-relaxed max-w-[65ch]">{p.description}</p>

          {p.blades && p.blades.length > 0 ? (
            <div className="space-y-4">
              {p.blades.map((blade, idx) => (
                <article key={blade.id} className="p-4 rounded-lg bg-[#15171B] border border-[#EDEBE6]/08">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[#EDEBE6]">
                      {String(idx + 1).padStart(2, '0')} · {blade.name}
                    </h3>
                    <span className="text-[11px] font-mono text-[#8C8E93]">{blade.badge}</span>
                  </div>
                  <p className="text-xs sm:text-sm text-[#EDEBE6]/80 mt-1.5 leading-relaxed">{blade.description}</p>
                  {blade.highlights && (
                    <ul className="mt-2 space-y-1 text-xs text-[#8C8E93] list-disc pl-4">
                      {blade.highlights.map((h) => (
                        <li key={h}>{h}</li>
                      ))}
                    </ul>
                  )}
                  <ul className="flex flex-wrap gap-1.5 list-none p-0 mt-3 mb-2">
                    {blade.stack.map((s) => (
                      <li
                        key={s}
                        className="text-[11px] font-mono px-2 py-0.5 bg-[#1F2023] text-[#8C8E93] border border-[#EDEBE6]/08 rounded"
                      >
                        {s}
                      </li>
                    ))}
                  </ul>
                  {blade.link && (
                    <a
                      href={blade.link}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs text-[#C3352B] hover:underline inline-flex items-center gap-1 mt-1"
                    >
                      <span>{blade.linkLabel || 'View on GitHub'}</span>
                      <IconArrowUpRight className="w-3 h-3" />
                    </a>
                  )}
                </article>
              ))}
            </div>
          ) : (
            <>
              {p.competencies && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
                  {p.competencies.map((c) => (
                    <div key={c.area} className="p-3 rounded-lg bg-[#15171B] border border-[#EDEBE6]/08">
                      <h3 className="text-xs font-semibold text-[#EDEBE6]">{c.area}</h3>
                      <p className="text-xs text-[#8C8E93] mt-1 leading-relaxed">{c.detail}</p>
                    </div>
                  ))}
                </div>
              )}
              <ul className="flex flex-wrap gap-1.5 list-none p-0 mb-3">
                {p.stack.map((s) => (
                  <li
                    key={s}
                    className="text-xs font-mono px-2 py-0.5 bg-[#1F2023] text-[#8C8E93] border border-[#EDEBE6]/08 rounded"
                  >
                    {s}
                  </li>
                ))}
              </ul>
              {p.isContact && (
                <ul className="flex flex-wrap gap-4 list-none p-0 text-xs font-mono">
                  <li>
                    <a href="https://abdelkafi007.github.io/writeups/" target="_blank" rel="noreferrer" className="text-[#C3352B] hover:underline">
                      CTF Writeups
                    </a>
                  </li>
                  <li>
                    <a href="https://github.com/abdelkafi007" target="_blank" rel="noreferrer" className="text-[#EDEBE6] hover:underline">
                      GitHub (@abdelkafi007)
                    </a>
                  </li>
                  <li>
                    <a href="https://linkedin.com/in/abdelkafi-oumnih-91b37b32b/" target="_blank" rel="noreferrer" className="text-[#EDEBE6] hover:underline">
                      LinkedIn
                    </a>
                  </li>
                  <li>
                    <a href="mailto:oumnihabdelkafi0@gmail.com" className="text-[#EDEBE6] hover:underline">
                      oumnihabdelkafi0@gmail.com
                    </a>
                  </li>
                </ul>
              )}
            </>
          )}
        </section>
      ))}
    </div>
  );
}

// ==========================================
// OVERLAYS & UI
// ==========================================

function DecryptingOverlay({ onComplete }: { onComplete: () => void }) {
  const { progress, active } = useProgress();
  const [displayProgress, setDisplayProgress] = useState(0);
  const startedAt = useRef(Date.now());
  const doneRef = useRef(false);

  useEffect(() => {
    setDisplayProgress((prev) => Math.max(prev, Math.round(progress)));
  }, [progress]);

  useEffect(() => {
    if (doneRef.current) return;

    const finish = () => {
      if (doneRef.current) return;
      doneRef.current = true;
      onComplete();
    };

    if (progress >= 100 && !active) {
      const elapsed = Date.now() - startedAt.current;
      const minDuration = prefersReducedMotion ? 0 : 800;
      const timer = setTimeout(finish, Math.max(0, minDuration - elapsed) + 200);
      return () => clearTimeout(timer);
    }

    const stallTimer = setTimeout(finish, 6000);
    return () => clearTimeout(stallTimer);
  }, [progress, active, onComplete]);

  return (
    <div
      role="status"
      aria-live="polite"
      className="absolute inset-0 z-[100] flex flex-col items-center justify-center bg-[#0B0C0E] transition-opacity duration-500 p-4 font-sans"
    >
      <div className="flex flex-col items-center text-center">
        <div className="text-base sm:text-lg mb-3 font-medium text-[#EDEBE6] tracking-tight">
          Loading server deck…
        </div>
        <div className="w-56 sm:w-64 h-1 bg-[#1F2023] border border-[#EDEBE6]/10 rounded-full overflow-hidden">
          <div
            className="h-full bg-[#C3352B] transition-all duration-150 rounded-full"
            style={{ width: `${displayProgress}%` }}
          />
        </div>
        <div className="mt-2 text-xs font-mono text-[#8C8E93] tabular-nums">{displayProgress}%</div>
        <div className="mt-4 text-xs font-mono text-[#55575C]">
          Oumnih Abdelkafi · Cybersecurity & Systems Portfolio
        </div>
      </div>
    </div>
  );
}

function TerminalOverlay({
  project,
  activeNodeId,
  initialBladeId,
  onSelectNode,
  onClose,
}: {
  project: Project | null;
  activeNodeId: string | null;
  initialBladeId: string | null;
  onSelectNode: (id: string) => void;
  onClose: () => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const [expandedBladeId, setExpandedBladeId] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<'All' | ProjectCategory>('All');
  const [copiedEmail, setCopiedEmail] = useState(false);
  const prevProjectIdRef = useRef<string | null>(null);

  // Initialize or reset expanded blade and category filter when active rack or targeted blade changes
  useEffect(() => {
    setSelectedCategory('All');
    if (project?.blades && project.blades.length > 0) {
      const targetExists =
        initialBladeId && project.blades.some((b) => b.id === initialBladeId);
      setExpandedBladeId(targetExists ? initialBladeId : project.blades[0].id);
    } else {
      setExpandedBladeId(null);
    }
  }, [project?.id, initialBladeId]);

  const toggleBlade = useCallback((id: string) => {
    setExpandedBladeId((prev) => (prev === id ? null : id));
  }, []);

  const handleCopyEmail = useCallback(async () => {
    try {
      await navigator.clipboard.writeText('oumnihabdelkafi0@gmail.com');
      setCopiedEmail(true);
      setTimeout(() => setCopiedEmail(false), 2000);
    } catch {
      // Fallback gracefully if clipboard API is restricted
    }
  }, []);

  const handleClose = useCallback(() => {
    if (containerRef.current) {
      gsap.to(containerRef.current, {
        y: 16,
        scale: 0.985,
        opacity: 0,
        duration: prefersReducedMotion ? 0.01 : 0.18,
        ease: 'power2.in',
        onComplete: onClose,
      });
    } else {
      onClose();
    }
  }, [onClose]);

  // Animate entrance only when modal opens from closed state (switching racks feels crisp and instant)
  useEffect(() => {
    const isOpeningFromClosed = !prevProjectIdRef.current && Boolean(project);
    prevProjectIdRef.current = project?.id ?? null;

    if (containerRef.current && project && isOpeningFromClosed) {
      gsap.fromTo(
        containerRef.current,
        { y: 18, scale: 0.985, opacity: 0 },
        {
          y: 0,
          scale: 1,
          opacity: 1,
          duration: prefersReducedMotion ? 0.01 : 0.24,
          ease: 'power3.out',
        },
      );
      closeBtnRef.current?.focus();
    }
  }, [project]);

  useEffect(() => {
    if (!project) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [project, handleClose]);

  const filteredBlades = useMemo(() => {
    if (!project?.blades) return [];
    if (selectedCategory === 'All') return project.blades;
    return project.blades.filter((b) => b.category === selectedCategory);
  }, [project?.blades, selectedCategory]);

  const categoryCounts = useMemo(() => {
    const blades = project?.blades || [];
    return {
      All: blades.length,
      'Detection & SOC': blades.filter((b) => b.category === 'Detection & SOC').length,
      'Systems & Cloud': blades.filter((b) => b.category === 'Systems & Cloud').length,
      'Infra & CTF': blades.filter((b) => b.category === 'Infra & CTF').length,
    };
  }, [project?.blades]);

  if (!project) return null;

  const hasBlades = Boolean(project.blades && project.blades.length > 0);
  const categories: ('All' | ProjectCategory)[] = [
    'All',
    'Detection & SOC',
    'Systems & Cloud',
    'Infra & CTF',
  ];

  const rackTabs: { id: string; label: string; color: string }[] = [
    { id: 'projects', label: 'Projects', color: '#1F9D6B' },
    { id: 'about_me', label: 'About', color: '#2F6FE0' },
    { id: 'contacts', label: 'Contacts', color: '#1198B0' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 lg:justify-end lg:pr-[6%] bg-[#0B0C0E]/75 backdrop-blur-[5px] transition-all overflow-hidden pointer-events-auto"
      onClick={handleClose}
    >
      <div
        ref={containerRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="terminal-title"
        onClick={(e) => e.stopPropagation()}
        className="relative w-full sm:max-w-xl lg:max-w-2xl bg-[#121316]/98 border border-[#EDEBE6]/10 border-t-[#EDEBE6]/16 rounded-xl shadow-2xl shadow-black/60 font-sans flex flex-col max-h-[88dvh] overflow-hidden"
      >
        {/* Modal Header — Rack Switcher + Esc Close */}
        <div className="flex justify-between items-center gap-2 px-3.5 sm:px-5 py-2.5 border-b border-[#EDEBE6]/08 z-10 flex-none bg-[#15171B]">
          <nav aria-label="Switch server rack" className="flex items-center gap-1 overflow-x-auto custom-scrollbar">
            {rackTabs.map((tab) => {
              const isCurrent = activeNodeId === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onSelectNode(tab.id)}
                  className={`px-2.5 py-1 rounded-md text-xs font-mono transition-all cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap active:scale-[0.98] ${
                    isCurrent
                      ? 'bg-[#202228] text-[#EDEBE6] border border-[#EDEBE6]/14'
                      : 'text-[#8C8E93] hover:text-[#EDEBE6] hover:bg-[#1B1D22] border border-transparent'
                  }`}
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full flex-shrink-0"
                    style={{
                      backgroundColor: tab.color,
                      opacity: isCurrent ? 1 : 0.45,
                    }}
                  />
                  <span>{tab.label}</span>
                </button>
              );
            })}
            {activeNodeId === 'classified' && (
              <span className="px-2.5 py-1 rounded-md text-xs font-mono bg-[#202228] text-[#EDEBE6] border border-[#7C3FC4]/40 inline-flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-[#7C3FC4]" />
                <span>Classified</span>
              </span>
            )}
          </nav>

          <div className="flex items-center gap-2 flex-shrink-0">
            <span className="hidden sm:inline-block font-mono text-[10px] text-[#55575C] px-1.5 py-0.5 rounded bg-[#0E0F12] border border-[#EDEBE6]/08">
              ESC
            </span>
            <button
              ref={closeBtnRef}
              type="button"
              onClick={handleClose}
              aria-label="Close dialog"
              className="w-7 h-7 flex items-center justify-center text-[#8C8E93] hover:text-[#EDEBE6] hover:bg-[#23252B] active:scale-[0.96] rounded-md transition-all cursor-pointer"
            >
              <IconClose className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Modal Body — Vertically scrollable underneath the fixed header */}
        <div className="p-4 sm:p-6 overflow-y-auto custom-scrollbar select-text flex-1 z-10 space-y-4">
          {hasBlades ? (
            /* ============================================================ */
            /* 1. VERTICAL SERVER BLADE LIST WITH RANKING & FILTERING       */
            /* ============================================================ */
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#EDEBE6]/08">
                <div>
                  <h2 id="terminal-title" className="text-lg sm:text-xl font-semibold text-[#EDEBE6] tracking-[-0.015em]">
                    {project.title}
                  </h2>
                  {project.tagline && (
                    <p className="text-xs sm:text-[13px] text-[#8C8E93] mt-1 font-normal max-w-[54ch] leading-relaxed">
                      {project.tagline}
                    </p>
                  )}
                </div>
                <span className="flex-shrink-0 font-mono text-[11px] text-[#8C8E93] bg-[#191B20] border border-[#EDEBE6]/08 px-2 py-1 rounded tabular-nums">
                  {String(filteredBlades.length).padStart(2, '0')} / {String(project.blades!.length).padStart(2, '0')}
                </span>
              </div>

              {/* Category Filter Strip */}
              <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Filter projects by domain">
                {categories.map((cat) => {
                  const active = selectedCategory === cat;
                  const count = categoryCounts[cat];
                  return (
                    <button
                      key={cat}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => {
                        setSelectedCategory(cat);
                        const nextList =
                          cat === 'All'
                            ? project.blades!
                            : project.blades!.filter((b) => b.category === cat);
                        if (nextList.length > 0) {
                          setExpandedBladeId(nextList[0].id);
                        }
                      }}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-mono transition-all cursor-pointer inline-flex items-center gap-1.5 active:scale-[0.98] ${
                        active
                          ? 'bg-[#EDEBE6] text-[#0B0C0E] font-medium'
                          : 'bg-[#17191E] text-[#8C8E93] hover:text-[#EDEBE6] border border-[#EDEBE6]/08 hover:border-[#EDEBE6]/18'
                      }`}
                    >
                      <span>{cat}</span>
                      <span className={`tabular-nums text-[10px] ${active ? 'text-[#0B0C0E]/70' : 'text-[#55575C]'}`}>
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Vertical List of Server Blades */}
              <div className="space-y-2.5" role="region" aria-label="Server Blades">
                {filteredBlades.map((blade) => {
                  const globalIdx = project.blades!.findIndex((b) => b.id === blade.id);
                  const isExpanded = expandedBladeId === blade.id;
                  return (
                    <article
                      key={blade.id}
                      className={`rounded-lg border transition-all duration-200 overflow-hidden ${
                        isExpanded
                          ? 'bg-[#17191E] border-[#EDEBE6]/15 border-l-2 border-l-[#C3352B]'
                          : 'bg-[#141519] border-[#EDEBE6]/08 hover:border-[#EDEBE6]/15 hover:bg-[#16181D]'
                      }`}
                    >
                      {/* Blade Header / Trigger Button */}
                      <button
                        type="button"
                        onClick={() => toggleBlade(blade.id)}
                        aria-expanded={isExpanded}
                        className="w-full px-3.5 py-3 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer select-none"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`font-mono text-xs font-medium tracking-wide flex-shrink-0 tabular-nums ${
                              isExpanded ? 'text-[#C3352B]' : 'text-[#55575C]'
                            }`}
                          >
                            {String(globalIdx + 1).padStart(2, '0')}
                          </span>

                          <span
                            className={`text-sm font-medium tracking-tight truncate ${
                              isExpanded ? 'text-[#EDEBE6]' : 'text-[#EDEBE6]/80'
                            }`}
                          >
                            {blade.name}
                          </span>

                          {blade.featured && (
                            <span className="flex-shrink-0 px-1.5 py-0.5 rounded-[3px] text-[9px] font-mono uppercase tracking-wider bg-[#C3352B]/15 border border-[#C3352B]/35 text-[#F08A82]">
                              Flagship
                            </span>
                          )}

                          {blade.badge && (
                            <span className="hidden md:inline-flex flex-shrink-0 px-2 py-0.5 rounded text-[10px] font-mono bg-[#0E0F12]/80 border border-[#EDEBE6]/08 text-[#8C8E93]">
                              {blade.badge}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2 flex-shrink-0">
                          <IconChevronDown
                            className={`w-4 h-4 text-[#55575C] transition-transform duration-300 ${
                              isExpanded ? 'rotate-180 text-[#EDEBE6]/80' : ''
                            }`}
                          />
                        </div>
                      </button>

                      {/* Accordion Expandable Content */}
                      <div
                        className={`grid transition-all duration-300 ease-out ${
                          isExpanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0 pointer-events-none'
                        }`}
                      >
                        <div className="overflow-hidden">
                          <div className="px-4 pb-4 pt-3 border-t border-[#EDEBE6]/08 space-y-3.5">
                            {/* Blade Tagline */}
                            {blade.tagline && (
                              <p className="text-xs text-[#8C8E93] font-medium leading-relaxed">
                                {blade.tagline}
                              </p>
                            )}

                            {/* Detailed Description */}
                            <p className="text-xs sm:text-[13.5px] text-[#EDEBE6]/85 leading-relaxed max-w-[65ch] font-sans">
                              {blade.description}
                            </p>

                            {/* Verified Engineering Highlights */}
                            {blade.highlights && blade.highlights.length > 0 && (
                              <ul className="space-y-1.5 pt-0.5 list-none p-0">
                                {blade.highlights.map((item) => (
                                  <li
                                    key={item}
                                    className="flex items-start gap-2 text-xs text-[#EDEBE6]/75 leading-relaxed"
                                  >
                                    <span className="mt-[7px] w-1 h-1 rounded-full bg-[#C3352B] flex-shrink-0" />
                                    <span>{item}</span>
                                  </li>
                                ))}
                              </ul>
                            )}

                            {/* Tech Stack Tags */}
                            {blade.stack && blade.stack.length > 0 && (
                              <div className="flex flex-wrap gap-1.5 pt-0.5">
                                {blade.stack.map((tech) => (
                                  <span
                                    key={tech}
                                    className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-mono bg-[#0F1014] border border-[#EDEBE6]/08 text-[#8C8E93]"
                                  >
                                    {tech}
                                  </span>
                                ))}
                              </div>
                            )}

                            {/* GitHub Action Button */}
                            {blade.link && (
                              <div className="pt-1">
                                <a
                                  href={blade.link}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-2 px-3.5 py-2 bg-[#C3352B] hover:bg-[#B02F26] active:scale-[0.98] text-white font-medium rounded-md text-xs transition-all cursor-pointer shadow-sm"
                                >
                                  <IconGithub className="w-3.5 h-3.5" />
                                  <span>{blade.linkLabel || 'View on GitHub'}</span>
                                  <IconArrowUpRight className="w-3 h-3 text-white/75" />
                                </a>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          ) : (
            /* ============================================================ */
            /* DEFAULT PANEL VIEW (For About Me, Contacts & Classified)     */
            /* ============================================================ */
            <div className="space-y-5">
              <div className="pb-3 border-b border-[#EDEBE6]/08">
                <h2 id="terminal-title" className="text-lg sm:text-xl font-semibold text-[#EDEBE6] tracking-[-0.015em]">
                  {project.title}
                </h2>
                {project.tagline && (
                  <p className="text-xs sm:text-[13px] text-[#8C8E93] mt-1 font-normal leading-normal">
                    {project.tagline}
                  </p>
                )}
                {project.stack && project.stack.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-3">
                    {project.stack.map((tech) => (
                      <span
                        key={tech}
                        className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-mono bg-[#181A20] border border-[#EDEBE6]/08 text-[#8C8E93]"
                      >
                        {tech}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Lead Description */}
              <div className="text-sm text-[#EDEBE6]/85 leading-relaxed font-normal font-sans max-w-[65ch] space-y-3">
                {project.description.split('\n\n').map((paragraph, i) => (
                  <p key={i} className="whitespace-pre-line">
                    {paragraph}
                  </p>
                ))}
              </div>

              {/* Structured Core Competencies (About Me) */}
              {project.competencies && project.competencies.length > 0 && (
                <div className="space-y-2.5 pt-1">
                  <h3 className="text-[11px] font-mono uppercase tracking-wider text-[#8C8E93]">
                    Core technical domains
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {project.competencies.map((comp) => (
                      <div
                        key={comp.area}
                        className="p-3.5 rounded-lg bg-[#16181D] border border-[#EDEBE6]/08 border-l-2 border-l-[#2F6FE0]/70 space-y-1.5"
                      >
                        <div className="text-xs font-semibold text-[#EDEBE6] tracking-tight">
                          {comp.area}
                        </div>
                        <p className="text-xs text-[#8C8E93] leading-relaxed">
                          {comp.detail}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Action Links */}
              <div className="pt-1">
                {project.link && !project.isContact && (
                  <a
                    href={project.link}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 px-4 py-2 bg-[#C3352B] hover:bg-[#B02F26] active:scale-[0.98] text-white font-medium rounded-md text-xs transition-all cursor-pointer shadow-sm"
                  >
                    <span>View project</span>
                    <IconArrowUpRight className="w-3.5 h-3.5" />
                  </a>
                )}

                {/* Contact Actions: One Primary Accent + Surface-2 Secondary Cards + Copy Email */}
                {project.isContact && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full">
                    {/* 1. Primary Action: Writeups Platform */}
                    <a
                      href="https://abdelkafi007.github.io/writeups/"
                      target="_blank"
                      rel="noreferrer"
                      className="p-3.5 bg-[#C3352B] hover:bg-[#B02F26] active:scale-[0.99] border border-transparent rounded-lg transition-all group cursor-pointer flex items-center justify-between shadow-sm"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <IconShield className="w-4 h-4 text-white flex-shrink-0" />
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-white">CTF writeups</div>
                          <div className="text-[11px] font-mono text-white/80 truncate">
                            abdelkafi007.github.io/writeups
                          </div>
                        </div>
                      </div>
                      <IconArrowUpRight className="w-3.5 h-3.5 text-white/90 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform flex-shrink-0" />
                    </a>

                    {/* 2. Secondary Action: GitHub */}
                    <a
                      href="https://github.com/abdelkafi007"
                      target="_blank"
                      rel="noreferrer"
                      className="p-3.5 bg-[#181A20] hover:bg-[#1F2128] active:scale-[0.99] border border-[#EDEBE6]/08 hover:border-[#EDEBE6]/18 rounded-lg transition-all group cursor-pointer flex items-center justify-between"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <IconGithub className="w-4 h-4 text-[#8C8E93] group-hover:text-[#EDEBE6] transition-colors flex-shrink-0" />
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-[#EDEBE6]">GitHub</div>
                          <div className="text-[11px] font-mono text-[#8C8E93] truncate">@abdelkafi007</div>
                        </div>
                      </div>
                      <IconArrowUpRight className="w-3.5 h-3.5 text-[#55575C] group-hover:text-[#EDEBE6] transition-colors flex-shrink-0" />
                    </a>

                    {/* 3. Secondary Action: LinkedIn */}
                    <a
                      href="https://linkedin.com/in/abdelkafi-oumnih-91b37b32b/"
                      target="_blank"
                      rel="noreferrer"
                      className="p-3.5 bg-[#181A20] hover:bg-[#1F2128] active:scale-[0.99] border border-[#EDEBE6]/08 hover:border-[#EDEBE6]/18 rounded-lg transition-all group cursor-pointer flex items-center justify-between"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <IconLinkedin className="w-4 h-4 text-[#8C8E93] group-hover:text-[#EDEBE6] transition-colors flex-shrink-0" />
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-[#EDEBE6]">LinkedIn</div>
                          <div className="text-[11px] font-mono text-[#8C8E93] truncate">in/abdelkafi-oumnih</div>
                        </div>
                      </div>
                      <IconArrowUpRight className="w-3.5 h-3.5 text-[#55575C] group-hover:text-[#EDEBE6] transition-colors flex-shrink-0" />
                    </a>

                    {/* 4. Secondary Action: Direct Email + One-Click Copy */}
                    <div className="p-3.5 bg-[#181A20] border border-[#EDEBE6]/08 hover:border-[#EDEBE6]/18 rounded-lg transition-all flex items-center justify-between gap-2">
                      <a
                        href="mailto:oumnihabdelkafi0@gmail.com"
                        className="flex items-center gap-2.5 min-w-0 group flex-1"
                      >
                        <IconMail className="w-4 h-4 text-[#8C8E93] group-hover:text-[#EDEBE6] transition-colors flex-shrink-0" />
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-[#EDEBE6] group-hover:underline">Email</div>
                          <div className="text-[11px] font-mono text-[#8C8E93] truncate">
                            oumnihabdelkafi0@gmail.com
                          </div>
                        </div>
                      </a>
                      <button
                        type="button"
                        onClick={handleCopyEmail}
                        aria-label="Copy email address"
                        className="px-2 py-1 rounded bg-[#121316] hover:bg-[#23252C] border border-[#EDEBE6]/10 text-[10px] font-mono text-[#8C8E93] hover:text-[#EDEBE6] transition-colors cursor-pointer inline-flex items-center gap-1 flex-shrink-0 active:scale-[0.97]"
                      >
                        {copiedEmail ? (
                          <>
                            <IconCheck className="w-3 h-3 text-[#1F9D6B]" />
                            <span className="text-[#EDEBE6]">Copied</span>
                          </>
                        ) : (
                          <>
                            <IconCopy className="w-3 h-3" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ==========================================
// COMMAND LINE INTERFACE (Mobile Friendly)
// ==========================================

function TerminalCLI({
  onUnlock,
  unlockedNodes,
  setActiveProject,
  onOpenBlade,
}: {
  onUnlock: (code: string) => void;
  unlockedNodes: string[];
  setActiveProject: (id: string) => void;
  onOpenBlade: (bladeId: string) => void;
}) {
  const [input, setInput] = useState('');
  const [history, setHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [log, setLog] = useState<{ cmd: string; out: string[] }[]>([]);
  const [isCollapsed, setIsCollapsed] = useState(false);

  const bottomRef = useRef<HTMLDivElement>(null);

  // Default collapsed on small screens to preserve 3D canvas visibility
  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setIsCollapsed(true);
    }
  }, []);

  useEffect(() => {
    if (!prefersReducedMotion) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    } else {
      bottomRef.current?.scrollIntoView({ behavior: 'auto' });
    }
  }, [log]);

  const executeCommand = (rawCmd: string) => {
    if (!rawCmd.trim()) return;
    const cmd = rawCmd.trim();
    const parts = cmd.split(/\s+/);
    const base = parts[0].toLowerCase();
    const blades = PROJECTS_DATA.projects.blades || [];

    let out: string[] = [];
    if (base === 'help') {
      out = [
        'Commands: projects, ls [projects], open <1-8|id>, about, contacts, writeups, github, linkedin, email, cat <rack>, clear, help',
      ];
    } else if (base === 'ls') {
      const sub = parts[1]?.toLowerCase();
      if (sub === 'projects' || sub === 'projects/') {
        out = blades.map(
          (b, i) =>
            `  ${String(i + 1).padStart(2, '0')}  ${b.name}${b.featured ? ' [FLAGSHIP]' : ''} — ${b.badge}`,
        );
      } else {
        const topNames = blades
          .slice(0, 3)
          .map((b) => b.name)
          .join(' · ');
        out = [
          `projects/   [${blades.length} units · ${topNames} +${Math.max(0, blades.length - 3)} more]`,
          'about_me/   [Dossier · Competencies · ENSAO Class of 2029]',
          'contacts/   [Writeups Site · GitHub · LinkedIn · Email]',
        ];
      }
    } else if (base === 'open') {
      const arg = parts[1]?.toLowerCase();
      if (!arg) {
        out = [`usage: open <1-${blades.length} | project-id> (try 'ls projects')`];
      } else {
        const asIndex = Number(arg);
        const match =
          !Number.isNaN(asIndex) && asIndex >= 1 && asIndex <= blades.length
            ? blades[asIndex - 1]
            : blades.find(
                (b) =>
                  b.id.toLowerCase() === arg ||
                  b.name.toLowerCase().includes(arg),
              );
        if (match) {
          out = [`Opening blade: ${match.name}...`];
          onOpenBlade(match.id);
        } else {
          out = [`open: '${arg}' not found. Run 'ls projects' to see available units.`];
        }
      }
    } else if (base === 'whoami' || base === 'about') {
      out = [
        'Oumnih Abdelkafi (abdelkafi007) // ENSAO Class of 2029',
        'Focus: NIDS & Packet Forensics (Suricata/Zeek), Cloud IAM Attack Graphs, Linux C Runtimes & SOC Tooling',
        'Status: Open to Cybersecurity Engineering Internships',
      ];
      setActiveProject('about_me');
    } else if (base === 'projects' || base === 'proj') {
      const topSummary = blades
        .slice(0, 3)
        .map((b) => b.name)
        .join(', ');
      out = [`Opening Projects Bay (${blades.length} units): ${topSummary}...`];
      setActiveProject('projects');
    } else if (base === 'contact' || base === 'contacts') {
      out = [
        'Uplinks: Writeups Platform, GitHub, LinkedIn, Email',
        'Direct Link: https://abdelkafi007.github.io/writeups/',
      ];
      setActiveProject('contacts');
    } else if (base === 'writeups') {
      out = [
        'Opening CTF writeups platform: https://abdelkafi007.github.io/writeups/',
        'Hosting: HTB Reactor, Enigma CVE, OverTheWire Bandit (0-34)',
      ];
      if (typeof window !== 'undefined') {
        window.open('https://abdelkafi007.github.io/writeups/', '_blank');
      }
    } else if (base === 'github') {
      out = ['Opening GitHub Profile: https://github.com/abdelkafi007'];
      if (typeof window !== 'undefined') {
        window.open('https://github.com/abdelkafi007', '_blank');
      }
    } else if (base === 'linkedin') {
      out = ['Opening LinkedIn: https://linkedin.com/in/abdelkafi-oumnih-91b37b32b/'];
      if (typeof window !== 'undefined') {
        window.open('https://linkedin.com/in/abdelkafi-oumnih-91b37b32b/', '_blank');
      }
    } else if (base === 'email') {
      out = ['Email: oumnihabdelkafi0@gmail.com'];
      if (typeof window !== 'undefined') {
        window.location.href = 'mailto:oumnihabdelkafi0@gmail.com';
      }
    } else if (cmd === 'sudo hire_me') {
      out = [
        'Available for cybersecurity engineering internships and junior security roles.',
        'Direct contact: oumnihabdelkafi0@gmail.com · ENSAO Class of 2029',
      ];
    } else if (base === 'clear') {
      setLog([]);
      setInput('');
      setHistory((h) => [...h, cmd]);
      setHistoryIndex(-1);
      return;
    } else if (base === 'cat') {
      const target = parts[1];
      if (!target) {
        out = ['usage: cat <rack> (e.g. cat projects, cat about_me, cat contacts)'];
      } else if (
        PROJECTS_DATA[target] &&
        (!PROJECTS_DATA[target].hidden || unlockedNodes.includes(target))
      ) {
        out = [`Opening ${target}...`];
        setActiveProject(target);
      } else {
        out = [`cat: ${target}: No such rack node`];
      }
    } else if (base === 'unlock') {
      const code = parts[1] || '';
      if (btoa(code) === 'NDQz') {
        out = ['[+] Classified node unlocked'];
        onUnlock('classified');
      } else {
        out = ['[-] Access denied: Invalid code'];
      }
    } else {
      out = [`command not found: ${base}. Type 'help' for commands.`];
    }

    setLog((prev) => {
      const newLog = [...prev, { cmd, out }];
      if (newLog.length > 8) return newLog.slice(newLog.length - 8);
      return newLog;
    });
    setHistory((h) => [...h, cmd]);
    setHistoryIndex(-1);
    setInput('');
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    e.stopPropagation();

    if (e.key === 'ArrowUp') {
      if (historyIndex < history.length - 1) {
        const nextIdx = historyIndex + 1;
        setHistoryIndex(nextIdx);
        setInput(history[history.length - 1 - nextIdx]);
      }
      e.preventDefault();
    } else if (e.key === 'ArrowDown') {
      if (historyIndex > 0) {
        const nextIdx = historyIndex - 1;
        setHistoryIndex(nextIdx);
        setInput(history[history.length - 1 - nextIdx]);
      } else if (historyIndex === 0) {
        setHistoryIndex(-1);
        setInput('');
      }
      e.preventDefault();
    } else if (e.key === 'Enter') {
      executeCommand(input);
    }
  };

  return (
    <div className="fixed bottom-0 left-0 w-full bg-[#141518]/95 backdrop-blur-md border-t border-[#EDEBE6]/10 font-mono text-xs sm:text-sm z-30 flex flex-col pointer-events-auto transition-all shadow-lg">
      {/* Terminal Bar Header (Mobile & Desktop Collapse) */}
      <div className="flex items-center justify-between px-3.5 py-2 bg-[#1A1C20]/95 border-b border-[#EDEBE6]/08 text-xs">
        <div className="flex items-center gap-2">
          <span className="w-1.5 h-1.5 rounded-full bg-[#1F9D6B]" />
          <span className="text-[#8C8E93] font-medium tracking-normal">
            guest@oumnih:~
          </span>
        </div>

        {/* Quick Command Chips + Collapse Toggle */}
        <div className="flex items-center gap-1.5 overflow-x-auto custom-scrollbar max-w-[65vw]">
          <button
            type="button"
            onClick={() => executeCommand('ls projects')}
            className="px-2 py-0.5 rounded bg-[#141518] hover:bg-[#23252A] text-[#8C8E93] hover:text-[#EDEBE6] border border-[#EDEBE6]/08 text-[11px] cursor-pointer whitespace-nowrap transition-colors"
          >
            ls projects
          </button>
          <button
            type="button"
            onClick={() => executeCommand('whoami')}
            className="px-2 py-0.5 rounded bg-[#141518] hover:bg-[#23252A] text-[#8C8E93] hover:text-[#EDEBE6] border border-[#EDEBE6]/08 text-[11px] cursor-pointer whitespace-nowrap transition-colors"
          >
            whoami
          </button>
          <button
            type="button"
            onClick={() => executeCommand('help')}
            className="hidden sm:inline-flex px-2 py-0.5 rounded bg-[#141518] hover:bg-[#23252A] text-[#8C8E93] hover:text-[#EDEBE6] border border-[#EDEBE6]/08 text-[11px] cursor-pointer whitespace-nowrap transition-colors"
          >
            help
          </button>
          <button
            type="button"
            onClick={() => setIsCollapsed(!isCollapsed)}
            aria-expanded={!isCollapsed}
            className="px-2 py-0.5 rounded bg-[#141518] hover:bg-[#23252A] text-[#8C8E93] hover:text-[#EDEBE6] border border-[#EDEBE6]/10 text-[11px] cursor-pointer whitespace-nowrap ml-1 transition-colors"
          >
            {isCollapsed ? 'Expand' : 'Hide'}
          </button>
        </div>
      </div>

      {!isCollapsed && (
        <div className="px-3.5 py-2.5 sm:px-4 sm:py-3">
          {log.length > 0 && (
            <div className="max-h-24 sm:max-h-32 overflow-y-auto mb-2 custom-scrollbar text-xs space-y-1.5">
              {log.map((entry, i) => (
                <div key={i} className="mb-1">
                  <div className="text-[#8C8E93] font-medium">guest@oumnih:~$ {entry.cmd}</div>
                  {entry.out.map((line, j) => (
                    <div key={j} className="ml-2 whitespace-pre-wrap text-[#EDEBE6]/85 font-mono tabular-nums">
                      {line}
                    </div>
                  ))}
                </div>
              ))}
              <div ref={bottomRef} />
            </div>
          )}

          <div className="flex items-center text-[#8C8E93]">
            <span className="mr-2 whitespace-nowrap font-medium text-xs">guest@oumnih:~$</span>
            <input
              aria-label="Terminal Input"
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              className="bg-transparent border-none outline-none w-full text-[#EDEBE6] focus:ring-0 placeholder-[#55575C] font-mono text-xs"
              autoComplete="off"
              spellCheck="false"
              placeholder="Try 'ls projects', 'open 1', 'whoami', 'writeups', or 'help'..."
            />
          </div>
        </div>
      )}
    </div>
  );
}

// ==========================================
// 3D SCENE
// ==========================================

function PacketAnimation({
  start,
  end,
  onComplete,
}: {
  start: THREE.Vector3;
  end: THREE.Vector3;
  onComplete: () => void;
}) {
  const sphereRef = useRef<THREE.Mesh>(null);

  useEffect(() => {
    if (sphereRef.current) {
      gsap.fromTo(
        sphereRef.current.position,
        { x: start.x, y: start.y, z: start.z },
        { x: end.x, y: end.y, z: end.z, duration: 0.45, ease: 'power2.in', onComplete },
      );
    }
  }, [start, end, onComplete]);

  return (
    <group>
      <Line points={[start, end]} color="#ef4444" lineWidth={2} transparent opacity={0.3} />
      <Sphere ref={sphereRef} args={[0.2, 16, 16]}>
        <meshStandardMaterial emissive="#ef4444" emissiveIntensity={5} color="#ef4444" />
      </Sphere>
    </group>
  );
}

function PersistentRackTether({
  activeNodeId,
  nodesData,
}: {
  activeNodeId: string;
  nodesData: Record<string, Project>;
}) {
  const { camera, size } = useThree();
  const isMobile = size.width < 768;
  const project = nodesData[activeNodeId];
  const color = project?.color || '#C3352B';

  const points = useMemo(() => {
    const distance = isMobile ? 13 : 12;
    const rackNdcX = isMobile ? 0 : -0.42;
    const rackNdcY = isMobile ? 0.4 : -0.08;
    const panelNdcX = isMobile ? 0 : 0.06;
    const panelNdcY = isMobile ? -0.15 : 0.0;

    const rPos = screenRelativeWorldPosition(camera, rackNdcX, rackNdcY, distance);
    const pPos = screenRelativeWorldPosition(camera, panelNdcX, panelNdcY, distance);
    return [rPos, pPos] as [THREE.Vector3, THREE.Vector3];
  }, [camera, isMobile, size.width, size.height]);

  return (
    <group>
      <Line
        points={points}
        color={color}
        lineWidth={1.5}
        transparent
        opacity={0.35}
      />
      <Sphere position={points[0]} args={[0.07, 12, 12]}>
        <meshBasicMaterial color={color} transparent opacity={0.65} />
      </Sphere>
      <Sphere position={points[1]} args={[0.07, 12, 12]}>
        <meshBasicMaterial color={color} transparent opacity={0.65} />
      </Sphere>
    </group>
  );
}

function LeviathanCreature() {
  const groupRef = useRef<THREE.Group>(null);
  const eyeRef = useRef<THREE.Mesh>(null);

  const { bodyGeometry, eyePos } = useMemo(() => {
    // Asymmetric elongated serpentine spine
    const pts = [
      new THREE.Vector3(-38, 0, -3),
      new THREE.Vector3(-22, 2.2, 2),
      new THREE.Vector3(-6, -0.6, -1.5),
      new THREE.Vector3(10, 1.4, 1.5),
      new THREE.Vector3(26, -0.5, 0),
      new THREE.Vector3(38, 0.9, -1.5),
    ];
    const curve = new THREE.CatmullRomCurve3(pts);
    const geom = new THREE.TubeGeometry(curve, 44, 2.4, 8, false);
    const pos = geom.attributes.position;
    const radialSegments = 8;

    for (let i = 0; i <= 44; i++) {
      const u = i / 44; // 0 = tail, 1 = head
      // Taper profile: slender tail, wide body, tapering head
      const width = Math.sin(Math.pow(u, 0.75) * Math.PI);
      const scale = 0.2 + 1.25 * width;
      const center = curve.getPointAt(u);
      for (let j = 0; j <= radialSegments; j++) {
        const idx = i * (radialSegments + 1) + j;
        if (idx < pos.count) {
          const vx = pos.getX(idx) - center.x;
          const vy = pos.getY(idx) - center.y;
          const vz = pos.getZ(idx) - center.z;
          pos.setXYZ(idx, center.x + vx * scale, center.y + vy * scale, center.z + vz * scale);
        }
      }
    }
    geom.computeVertexNormals();

    const headCenter = curve.getPointAt(0.96);
    const eyePosition = [headCenter.x, headCenter.y + 0.6, headCenter.z + 1.2] as [number, number, number];

    return { bodyGeometry: geom, eyePos: eyePosition };
  }, []);

  useFrame((state) => {
    if (!groupRef.current) return;

    if (prefersReducedMotion) {
      groupRef.current.position.set(30, 1.5, -50);
      groupRef.current.visible = true;
      if (eyeRef.current) {
        (eyeRef.current.material as THREE.MeshBasicMaterial).opacity = 0.35;
      }
      return;
    }

    const cycle = 120; // 2 minute cycle
    const transitDuration = 20; // ~20s transit
    const idleDuration = 100; // ~100s idle
    const elapsed = state.clock.elapsedTime % cycle;

    if (elapsed >= idleDuration) {
      const p = (elapsed - idleDuration) / transitDuration; // 0.0 -> 1.0
      groupRef.current.visible = true;

      // Slow drift across background horizon from x = -85 to x = +85
      const startX = -85;
      const endX = 85;
      const currentX = startX + (endX - startX) * p;
      const currentY = 1.0 + Math.sin(p * Math.PI) * 3.5;
      const currentZ = -48;

      groupRef.current.position.set(currentX, currentY, currentZ);
      groupRef.current.rotation.set(0, 0, Math.sin(p * Math.PI) * 0.04);

      // Pulse eye intensity slowly over several seconds
      if (eyeRef.current) {
        const pulse = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(state.clock.elapsedTime * 1.5));
        (eyeRef.current.material as THREE.MeshBasicMaterial).opacity = pulse;
      }
    } else {
      groupRef.current.visible = false;
      groupRef.current.position.set(-200, 0, -48);
    }
  });

  return (
    <group ref={groupRef} raycast={() => null}>
      <mesh geometry={bodyGeometry} raycast={() => null}>
        <meshStandardMaterial
          color="#14161A"
          roughness={0.95}
          metalness={0.05}
          emissive="#000000"
        />
      </mesh>
      {/* Dim pulsing eye dot */}
      <Sphere ref={eyeRef} args={[0.22, 16, 16]} position={eyePos} raycast={() => null}>
        <meshBasicMaterial color="#38BDF8" transparent opacity={0.6} />
      </Sphere>
    </group>
  );
}

function ServerRackModel({
  hovered,
  color,
  isActive,
}: {
  hovered: boolean;
  color: string;
  isActive: boolean;
}) {
  const { scene } = useGLTF('/server.glb');
  const { clonedScene, materials } = useMemo(() => {
    const clone = scene.clone(true);
    const mats: THREE.MeshStandardMaterial[] = [];
    clone.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        if (Array.isArray(mesh.material)) {
          mesh.material = mesh.material.map((m) => {
            const matClone = m.clone() as THREE.MeshStandardMaterial;
            matClone.envMapIntensity = 2.0;
            mats.push(matClone);
            return matClone;
          });
        } else if (mesh.material) {
          const matClone = mesh.material.clone() as THREE.MeshStandardMaterial;
          matClone.envMapIntensity = 2.0;
          mesh.material = matClone;
          mats.push(matClone);
        }
      }
    });
    return { clonedScene: clone, materials: mats };
  }, [scene]);

  useEffect(() => {
    return () => {
      materials.forEach((m) => m.dispose());
    };
  }, [materials]);

  useEffect(() => {
    const targetColor = isActive ? new THREE.Color(color) : hovered ? new THREE.Color('#C3352B') : null;
    const intensity = isActive ? 0.6 : hovered ? 0.35 : 0;

    materials.forEach((mat) => {
      if ('emissive' in mat && targetColor) {
        mat.emissive.copy(targetColor);
      }
      if ('emissiveIntensity' in mat) {
        mat.emissiveIntensity = intensity;
      }
    });
  }, [materials, hovered, isActive, color]);

  return (
    <group scale={isActive ? 1.45 : 1}>
      <primitive object={clonedScene} />
    </group>
  );
}

function ServerNode({
  position,
  color = '#C3352B',
  label,
  unitCount,
  onClick,
  isActive,
}: {
  position: [number, number, number];
  color?: string;
  label: string;
  unitCount?: number;
  onClick: () => void;
  isActive: boolean;
}) {
  const [hovered, setHover] = useState(false);
  const meshRef = useRef<THREE.Group>(null);
  const basePos = useMemo(() => new THREE.Vector3(...position), [position]);
  const targetPosRef = useRef(new THREE.Vector3());
  const { camera, size } = useThree();

  const activeTargetRef = useRef<{ position: THREE.Vector3; facing: THREE.Vector3 } | null>(null);

  useEffect(() => {
    if (isActive) {
      const isMobile = size.width < 768;
      const targetNdcX = isMobile ? 0 : -0.45;
      const targetNdcY = isMobile ? 0.42 : -0.1;
      const distance = isMobile ? 13 : 12;

      activeTargetRef.current = {
        position: screenRelativeWorldPosition(camera, targetNdcX, targetNdcY, distance),
        facing: camera.position.clone(),
      };
    } else {
      activeTargetRef.current = null;
    }
  }, [isActive, camera, size.width]);

  useEffect(() => {
    return () => {
      if (hovered) document.body.style.cursor = 'auto';
    };
  }, [hovered]);

  useFrame((state) => {
    if (!meshRef.current) return;

    const active = isActive && activeTargetRef.current;
    const targetPos = targetPosRef.current.copy(basePos);

    if (active) {
      targetPos.copy(activeTargetRef.current!.position);
    } else if (!isActive && !prefersReducedMotion) {
      targetPos.y = basePos.y + Math.sin(state.clock.elapsedTime * 2 + basePos.x) * 0.1;
    }

    meshRef.current.position.lerp(targetPos, 0.05);

    const targetRotationY = active
      ? Math.atan2(
          activeTargetRef.current!.facing.x - meshRef.current.position.x,
          activeTargetRef.current!.facing.z - meshRef.current.position.z,
        )
      : 0;
    meshRef.current.rotation.y += (targetRotationY - meshRef.current.rotation.y) * 0.05;
  });

  return (
    <group position={position} ref={meshRef}>
      {/* 3D Rack Mesh */}
      <group
        onClick={(e) => {
          e.stopPropagation();
          onClick();
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHover(true);
          document.body.style.cursor = 'pointer';
        }}
        onPointerOut={(e) => {
          e.stopPropagation();
          setHover(false);
          document.body.style.cursor = 'auto';
        }}
      >
        <ServerRackModel hovered={hovered} isActive={isActive} color={color} />
      </group>

      {/* Floating 2D Rack Label — semantic LED + restrained hardware tag */}
      <Html position={[0, 2.25, 0]} center style={{ pointerEvents: 'auto' }}>
        <button
          onClick={(e) => {
            e.stopPropagation();
            onClick();
          }}
          className={`font-mono text-xs px-2.5 py-1 bg-[#14161A]/95 border transition-all duration-200 whitespace-nowrap cursor-pointer rounded-md select-none inline-flex items-center gap-2 shadow-lg shadow-black/40 backdrop-blur-sm active:scale-[0.97]
          ${isActive ? 'opacity-0 scale-75 pointer-events-none' : 'opacity-100 scale-100'}
          ${hovered ? 'border-[#C3352B] text-[#EDEBE6] -translate-y-0.5' : 'border-[#EDEBE6]/15 text-[#EDEBE6]/80 hover:border-[#EDEBE6]/30 hover:text-[#EDEBE6]'}`}
        >
          <span
            className="w-1.5 h-1.5 rounded-full flex-shrink-0"
            style={{ backgroundColor: color }}
          />
          <span>{label}</span>
          {typeof unitCount === 'number' && (
            <span className="text-[10px] text-[#8C8E93] tabular-nums border-l border-[#EDEBE6]/12 pl-1.5">
              {String(unitCount).padStart(2, '0')}
            </span>
          )}
        </button>
      </Html>
    </group>
  );
}

function FallingLaptop({ onBoot }: { onBoot: () => void }) {
  const { scene } = useGLTF('/laptop.glb');
  const { clonedScene, materials } = useMemo(() => {
    const clone = scene.clone(true);
    const mats: THREE.MeshStandardMaterial[] = [];
    clone.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        if (Array.isArray(mesh.material)) {
          mesh.material = mesh.material.map((m) => {
            const matClone = m.clone() as THREE.MeshStandardMaterial;
            matClone.envMapIntensity = 2.5;
            mats.push(matClone);
            return matClone;
          });
        } else if (mesh.material) {
          const matClone = mesh.material.clone() as THREE.MeshStandardMaterial;
          matClone.envMapIntensity = 2.5;
          mesh.material = matClone;
          mats.push(matClone);
        }
      }
    });
    return { clonedScene: clone, materials: mats };
  }, [scene]);

  const laptopRef = useRef<THREE.Group>(null);
  const [hovered, setHover] = useState(false);

  useEffect(() => {
    return () => {
      materials.forEach((m) => m.dispose());
    };
  }, [materials]);

  useEffect(() => {
    const hoverColor = new THREE.Color('#C3352B');
    materials.forEach((mat) => {
      if ('emissive' in mat && hovered) {
        mat.emissive.copy(hoverColor);
      }
      if ('emissiveIntensity' in mat) {
        mat.emissiveIntensity = hovered ? 0.5 : 0;
      }
    });
  }, [materials, hovered]);

  // Support pressing Enter or Space to boot directly
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onBoot();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onBoot]);

  useEffect(() => {
    if (!laptopRef.current) return;

    if (prefersReducedMotion) {
      laptopRef.current.position.set(0, -2, 0);
      laptopRef.current.rotation.set(0.2, 3.14, 0);
      return;
    }

    gsap.fromTo(
      laptopRef.current.position,
      { x: 0, y: 40, z: -10 },
      { x: 0, y: -2, z: 0, duration: 2.2, ease: 'power3.out' },
    );

    gsap.fromTo(
      laptopRef.current.rotation,
      { x: -0.5, y: 0 },
      { x: 0.2, y: 3.14, duration: 2.2, ease: 'power2.out' },
    );
  }, []);

  useFrame((state) => {
    if (prefersReducedMotion) return;
    if (laptopRef.current && !gsap.isTweening(laptopRef.current.position)) {
      laptopRef.current.position.y = -2 + Math.sin(state.clock.elapsedTime * 2) * 0.35;
      laptopRef.current.position.x = 0;
      laptopRef.current.rotation.y = 3.14 + Math.sin(state.clock.elapsedTime * 0.5) * 0.1;
      laptopRef.current.rotation.x = 0.2 + Math.sin(state.clock.elapsedTime * 0.7) * 0.05;
    }
  });

  return (
    <group
      ref={laptopRef}
      onClick={(e) => {
        e.stopPropagation();
        onBoot();
      }}
      onPointerOver={() => {
        setHover(true);
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        setHover(false);
        document.body.style.cursor = 'auto';
      }}
    >
      <Center>
        <primitive object={clonedScene} scale={9.5} />
      </Center>

      {/* Boot Prompt & Identity Caption */}
      <Html position={[0, -2.35, 0]} center style={{ pointerEvents: 'auto' }}>
        <div className="flex flex-col items-center gap-2.5 select-none">
          <div className="text-center pointer-events-none">
            <div className="text-sm sm:text-base font-semibold text-[#EDEBE6] tracking-tight whitespace-nowrap">
              Oumnih Abdelkafi
            </div>
            <div className="text-[11px] font-mono text-[#8C8E93] whitespace-nowrap mt-0.5">
              Cybersecurity Engineering · ENSAO '29
            </div>
          </div>
          <button
            onClick={(e) => {
              e.stopPropagation();
              onBoot();
            }}
            className={`font-sans text-xs sm:text-sm font-medium px-6 sm:px-7 py-2.5 sm:py-3 bg-[#17181B]/95 border transition-all duration-200 whitespace-nowrap cursor-pointer rounded-md shadow-xl shadow-black/50 active:scale-[0.98] inline-flex items-center gap-2
            ${hovered ? 'border-[#C3352B] text-[#EDEBE6] bg-[#1E1F24]' : 'border-[#EDEBE6]/20 text-[#EDEBE6]/90 hover:border-[#C3352B]/80 hover:text-[#EDEBE6]'}`}
          >
            <span>Initialize deck</span>
            <span className="font-mono text-[10px] text-[#8C8E93] px-1.5 py-0.5 rounded bg-[#0B0C0E]/70 border border-[#EDEBE6]/10 hidden sm:inline">
              Enter
            </span>
          </button>
        </div>
      </Html>
    </group>
  );
}

// ------------------------------------------------
// MAIN SCENE
// ------------------------------------------------
function Scene({
  onNodeClick,
  phase,
  setPhase,
  activeNodeId,
  nodesData,
  unlockedNodes,
}: {
  onNodeClick: (id: string) => void;
  phase: Phase;
  setPhase: (p: Phase) => void;
  activeNodeId: string | null;
  nodesData: Record<string, Project>;
  unlockedNodes: string[];
}) {
  const { camera, size } = useThree();
  const starsRef = useRef<THREE.Group>(null);
  const isMobile = size.width < 768;

  const getRackPosition = useCallback(
    (key: string, defaultPos: [number, number, number]): [number, number, number] => {
      if (!isMobile) return defaultPos;
      // On mobile portrait: cluster racks gracefully with comfortable negative space
      if (key === 'projects') return [-3.8, -0.4, -3.0];
      if (key === 'about_me') return [0, 0.9, -5.2];
      if (key === 'contacts') return [3.8, -0.4, -3.0];
      return defaultPos;
    },
    [isMobile],
  );

  const [packetAnim, setPacketAnim] = useState<{
    start: THREE.Vector3;
    end: THREE.Vector3;
    targetId: string;
  } | null>(null);
  const [glitchActive, setGlitchActive] = useState(false);

  const handleBoot = useCallback(() => {
    setPhase('transition');
    if (!prefersReducedMotion) {
      setGlitchActive(true);
      setTimeout(() => setGlitchActive(false), 500);
    }
    const targetZ = cameraDistanceForAspect(size.width / size.height);

    gsap.to(camera.position, {
      x: 0,
      y: 4,
      z: targetZ,
      duration: prefersReducedMotion ? 0.01 : 1.8,
      ease: 'power2.out',
      onComplete: () => setPhase('main'),
    });
  }, [camera, setPhase, size.height, size.width]);

  const handleNodeClick = (id: string, pos: [number, number, number]) => {
    if (prefersReducedMotion) {
      onNodeClick(id);
      return;
    }

    setGlitchActive(true);
    setTimeout(() => setGlitchActive(false), 300);

    setPacketAnim({
      start: camera.position.clone(),
      end: new THREE.Vector3(...pos),
      targetId: id,
    });
  };

  useEffect(() => {
    if (phase === 'booting') {
      camera.position.set(0, 4, 28);
      camera.lookAt(0, 0, 0);
    }
  }, [phase, camera]);

  useEffect(() => {
    if (phase !== 'main') return;
    const targetZ = cameraDistanceForAspect(size.width / size.height);
    gsap.to(camera.position, { z: targetZ, duration: 0.5, ease: 'power2.out' });
  }, [size.width, size.height, phase, camera]);

  useFrame((state) => {
    if (starsRef.current && !prefersReducedMotion) {
      starsRef.current.rotation.y = state.clock.elapsedTime * 0.02;
      starsRef.current.rotation.x = state.clock.elapsedTime * 0.01;
    }
  });

  return (
    <>
      <color attach="background" args={['#0B0C0E']} />
      <fog attach="fog" args={['#0B0C0E', 18, 65]} />

      <Environment preset="city" />
      <ambientLight intensity={1.3} />
      <directionalLight position={[10, 20, 10]} intensity={3} color="#F59E0B" />
      <directionalLight position={[-10, 5, -10]} intensity={2} color="#DC2626" />

      <group ref={starsRef}>
        <Stars radius={50} depth={50} count={5000} factor={4} saturation={1} fade speed={2} />
      </group>

      {/* Subtle architectural deck floor grid to ground the 3 server racks */}
      {(phase === 'main' || phase === 'transition') && (
        <gridHelper args={[44, 26, '#23262F', '#14161B']} position={[0, -2.9, -4]} />
      )}

      {/* Leviathan Background Creature - Deep background atmospheric presence */}
      <Suspense fallback={null}>
        <LeviathanCreature />
      </Suspense>

      {phase === 'booting' && <FallingLaptop onBoot={handleBoot} />}

      {packetAnim && (
        <PacketAnimation
          start={packetAnim.start}
          end={packetAnim.end}
          onComplete={() => {
            onNodeClick(packetAnim.targetId);
            setPacketAnim(null);
          }}
        />
      )}

      {/* Persistent Connector Line from active rack node to its open panel */}
      {activeNodeId && (
        <PersistentRackTether
          activeNodeId={activeNodeId}
          nodesData={nodesData}
        />
      )}

      {(phase === 'main' || phase === 'transition') &&
        Object.entries(nodesData)
          .filter(([key, data]) => !data.hidden || unlockedNodes.includes(key))
          .map(([key, data]) => {
            const rackPos = getRackPosition(key, data.position);
            return (
              <ServerNode
                key={key}
                position={rackPos}
                label={data.label}
                unitCount={data.blades?.length}
                color={data.color}
                isActive={activeNodeId === key}
                onClick={() => handleNodeClick(key, rackPos)}
              />
            );
          })}

      <OrbitControls
        enabled={phase === 'main' && !activeNodeId}
        enablePan={false}
        enableZoom={false}
        rotateSpeed={0.7}
        maxPolarAngle={Math.PI / 2 + 0.1}
        enableDamping={!prefersReducedMotion}
        dampingFactor={0.08}
      />

      {!prefersReducedMotion && (
        <EffectComposer>
          {size.width / size.height >= 0.8 && (
            <Bloom luminanceThreshold={0.2} luminanceSmoothing={0.9} height={300} intensity={1.2} />
          )}
          <Glitch active={glitchActive} mode={GlitchMode.SPORADIC} delay={[0, 0]} duration={[0.1, 0.3]} ratio={0.8} />
        </EffectComposer>
      )}
    </>
  );
}

// ==========================================
// MAIN APP & DATA
// ==========================================

const PROJECTS_DATA: Record<string, Project> = {
  projects: {
    id: 'projects',
    title: 'Flagship Projects',
    tagline: 'Network forensics, cloud IAM graphs, Linux C runtimes, and defensive security tooling',
    description:
      'Eight production-minded cybersecurity and systems engineering projects ordered by engineering depth. Select any server blade to inspect architecture, verified outcomes, and source code.',
    stack: [
      'NIDS Forensics',
      'Cloud IAM Graph',
      'Microjail (C)',
      'SentinelSOC',
      'SSH Honeypot',
      'Threat Intel CLI',
      'Linux / KVM',
    ],
    position: [-6.8, 0, -3.2],
    label: 'Projects',
    color: '#1F9D6B',
    blades: [
      {
        id: 'nids_forensics_lab',
        name: 'NIDS & Traffic Forensics Lab',
        tagline: 'Dual-NIC Suricata 8 & Zeek 9 passive NSM sensor with PCAP binary carving',
        badge: 'Network Security',
        category: 'Detection & SOC',
        featured: true,
        title: 'NIDS & Network Traffic Forensics Lab',
        description:
          'Local Blue Team network monitoring and packet forensics lab built on a dual-homed QEMU/KVM topology. Pairs an IP-less promiscuous tap interface (GRO/LRO/TSO offloads disabled) and AF-PACKET ring buffers with 6 custom Suricata 8 rules and Zeek 9 protocol logging.',
        highlights: [
          '6 custom Suricata rules mapped to MITRE ATT&CK (T1046, T1071, T1572, T1587, T1048)',
          'Carved a simulated Cobalt Strike ELF64 stager from HTTP PCAP and reassembled DNS exfiltration chunks',
          'Diagnosed and fixed a host nftables FORWARD drop conflict between Docker Engine and libvirt',
        ],
        stack: ['Suricata 8', 'Zeek 9 NSM', 'QEMU/KVM', 'AF-PACKET', 'Wireshark', 'MITRE ATT&CK'],
        link: 'https://github.com/abdelkafi007/NIDS-Forensics-Lab',
        linkLabel: 'View on GitHub',
      },
      {
        id: 'cloud_iam_reachability',
        name: 'Cloud IAM Reachability Engine',
        tagline: 'Directed attack graph BFS analyzer for multi-hop AWS IAM escalation & policy right-sizing',
        badge: 'Cloud Security',
        category: 'Systems & Cloud',
        featured: true,
        title: 'Cloud IAM Reachability Engine',
        description:
          'Models Terraform-defined AWS IAM permissions as a directed graph and runs BFS reachability to find multi-hop privilege escalation paths that wildcard scanners miss. Correlates the graph with simulated CloudTrail logs to flag active escalation attempts and generate minimal JSON policies for over-privileged users.',
        highlights: [
          'Tested against a 102-user Terraform/Moto mock AWS lab with 2,800+ simulated CloudTrail events',
          'Detects multi-hop iam:CreateAccessKey, CreateLoginProfile, and policy-attachment escalation paths',
          'Flags dormant root accounts and exports least-privilege IAM JSON policies from observed actions',
        ],
        stack: ['Python 3.12', 'Terraform', 'AWS IAM', 'BFS Graph', 'Moto', 'CloudTrail'],
        link: 'https://github.com/abdelkafi007/cloud-iam-reachability-engine',
        linkLabel: 'View on GitHub',
      },
      {
        id: 'microjail',
        name: 'Microjail',
        tagline: 'Minimal Linux container runtime built from scratch in C',
        badge: 'Systems Programming',
        category: 'Systems & Cloud',
        featured: true,
        title: 'Microjail — Minimal Linux Container Runtime',
        description:
          'A minimal Linux container runtime written from scratch in C to explore how runtimes like runc isolate processes. Spawns a containerized shell via clone() and applies four Linux kernel isolation primitives without external daemon dependencies.',
        highlights: [
          'Kernel namespace isolation (PID, UTS, and mount) created directly via clone() with private /proc',
          'Alpine rootfs jailing via pivot_root(2) + umount2(MNT_DETACH) and cgroups v2 pids.max fork-bomb limit',
          'Drops all 64 Linux capabilities via prctl/libcap and applies a libseccomp BPF syscall filter',
        ],
        stack: ['C', 'Linux Namespaces', 'pivot_root', 'cgroups v2', 'libseccomp', 'libcap'],
        link: 'https://github.com/abdelkafi007/microjail',
        linkLabel: 'View on GitHub',
      },
      {
        id: 'sentinelsoc',
        name: 'SentinelSOC',
        tagline: 'Dockerized Wazuh SIEM lab with custom XML brute-force detection rules',
        badge: 'SIEM Lab',
        category: 'Detection & SOC',
        title: 'SentinelSOC',
        description:
          'A Docker Compose SOC lab pairing a Kali attacker container, an Ubuntu SSH target running a Wazuh agent, and a single-node Wazuh SIEM. Includes custom XML detection rules that escalate high-frequency SSH authentication failures to Critical alerts mapped to MITRE ATT&CK T1110.',
        highlights: [
          'Custom Wazuh XML rule correlating 5+ PAM auth failures (Rule 5503) per IP in 60s to Level 15 Critical',
          'Network-segmented Docker Compose setup isolating the attacker container from the SIEM network',
          'Reproducible Hydra SSH brute-force simulation with real-time Wazuh Dashboard alert triage',
        ],
        stack: ['Wazuh SIEM', 'Docker Compose', 'XML Rules', 'Ubuntu / rsyslog', 'Hydra', 'MITRE T1110'],
        link: 'https://github.com/abdelkafi007/SentinelSOC',
        linkLabel: 'View on GitHub',
      },
      {
        id: 'ssh_honeypot',
        name: 'SSH Honeypot',
        tagline: 'Containerized Cowrie SSH honeypot with attack simulator & Python IoC parser',
        badge: 'Deception Engineering',
        category: 'Detection & SOC',
        title: 'SSH Honeypot — Cowrie Telemetry Lab',
        description:
          'A containerized Cowrie SSH honeypot on Debian Bookworm exposing a decoy OpenSSH daemon to capture credentials, client fingerprints, post-login shell activity, and downloaded files. Includes a 4-phase attack simulator and a Python parser that extracts IoCs from Cowrie JSON logs.',
        highlights: [
          'Containerized non-root Cowrie setup with persistent volume mounts for JSON logs, TTY replays, and payloads',
          'Reproducible 4-phase attack script covering credential stuffing, recon, payload staging, and persistence',
          'Python log analyzer (analyze_logs.py) summarizing sessions, credential pairs, commands, and SHA-256 hashes',
        ],
        stack: ['Cowrie', 'Docker', 'Python 3', 'Bash', 'TTY Replay', 'JSON Telemetry'],
        link: 'https://github.com/abdelkafi007/SSH-Honeypot',
        linkLabel: 'View on GitHub',
      },
      {
        id: 'threat_intel',
        name: 'Threat Intel Triage CLI',
        tagline: 'Async SOC triage CLI querying VirusTotal & AbuseIPDB in parallel',
        badge: 'SOC Tooling',
        category: 'Detection & SOC',
        title: 'Threat Intel Triage CLI',
        description:
          'Fast, asynchronous command-line enrichment tool designed for SOC analysts. Automatically classifies IOCs (IPv4, Domain, MD5, SHA256), queries VirusTotal and AbuseIPDB concurrently, and renders a color-coded CRITICAL / SUSPICIOUS / SAFE verdict table using a custom risk-scoring engine.',
        highlights: [
          'Concurrent httpx + asyncio API enrichment eliminates manual multi-tab IOC lookups',
          'Auto-detects IPv4, domain, MD5, and SHA256 indicators with weighted risk verdicts',
        ],
        stack: ['Python 3', 'httpx & asyncio', 'Typer & Rich', 'VirusTotal API', 'AbuseIPDB API'],
        link: 'https://github.com/abdelkafi007/Threat-Intel',
        linkLabel: 'View on GitHub',
      },
      {
        id: 'mc_server',
        name: 'Minecraft Server Infrastructure',
        tagline: 'Systemd-isolated game server automation & authenticated RCON orchestration',
        badge: 'Infrastructure',
        category: 'Infra & CTF',
        title: 'Minecraft Server Infrastructure',
        description:
          'Production-style Linux server deployment pipeline featuring systemd process isolation, authenticated RCON protocol socket orchestration, scheduled backup rotation, and a lightweight Node.js / Express operations dashboard.',
        highlights: [
          'Systemd service hardening and isolated daemon lifecycle management',
          'Authenticated RCON socket bridge paired with automated backup rotation scripts',
        ],
        stack: ['Linux Systemd', 'RCON Protocol', 'Node.js / Express', 'Bash Automation', 'Daemon Ops'],
        link: 'https://github.com/abdelkafi007/mcserver-dashboard',
        linkLabel: 'View on GitHub',
      },
      {
        id: 'overthewire',
        name: 'OverTheWire: Bandit',
        tagline: 'Complete Linux wargame walkthrough & PrivEsc notes (levels 0–34)',
        badge: 'Wargame',
        category: 'Infra & CTF',
        title: 'OverTheWire: Bandit (0–34)',
        description:
          'Reproducible technical writeups covering all 34 levels of the OverTheWire Bandit wargame. Documents methodical mastery of POSIX command-line tooling, file permissions, raw network sockets, SSH port forwarding, cron abuse, and SUID privilege escalation.',
        highlights: [
          '100% completion across all 34 levels with reproducible methodology and explanations',
          'Covers SSH tunneling, cron exploitation, git forensics, and SUID privilege escalation',
        ],
        stack: ['Linux CLI', 'SUID PrivEsc', 'SSH Tunneling', 'Cron Exploitation', '100% Solved'],
        link: 'https://github.com/abdelkafi007/OverTheWire-Bandit-Writeups',
        linkLabel: 'View on GitHub',
      },
    ],
  },
  about_me: {
    id: 'about_me',
    title: 'Oumnih Abdelkafi',
    tagline: 'Cybersecurity Engineering Student · ENSAO (Class of 2029)',
    description:
      'I am Oumnih Abdelkafi, a 19-year-old Cybersecurity Engineering student at ENSAO (École Nationale des Sciences Appliquées d\'Oujda, Morocco), pursuing a State Engineering Degree in Cybersecurity & Distributed Information Systems (Class of 2029). I build detection systems, kernel-level isolation tools, and reproducible security labs from first principles.',
    competencies: [
      {
        area: 'Network Detection, Forensics & SOC',
        detail:
          'Suricata custom rule authoring (MITRE ATT&CK / OWASP), Zeek NSM protocol telemetry, AF-PACKET passive tap tuning, Wireshark binary carving, log normalization (auth.log, syslog, journald), and async IOC enrichment.',
      },
      {
        area: 'Cloud Security & Adversary Deception',
        detail:
          'Cloud IAM directed attack graph modeling, BFS multi-hop privilege escalation detection, AWS CloudTrail telemetry fusion, least-privilege policy synthesis, and containerized Cowrie SSH honeypots.',
      },
      {
        area: 'Linux Kernel & Systems Engineering',
        detail:
          'C systems programming (clone(), namespaces, pivot_root, cgroups v2, seccomp-BPF), QEMU/KVM virtualization, systemd daemonization, nftables/iptables firewall engineering, auditd, and POSIX automation.',
      },
      {
        area: 'Vulnerability Analysis & CTF Research',
        detail:
          'Systematic vulnerability triage, SSH attack mitigation, SUID & cron privilege escalation, and published technical writeups across Hack The Box and OverTheWire.',
      },
    ],
    stack: [
      'ENSAO Class of 2029',
      'Suricata & Zeek NSM',
      'C / Python / Bash',
      'Linux Kernel & KVM',
      'Cloud IAM & Terraform',
      'SIEM & Threat Hunting',
    ],
    position: [0, 0, -5.5],
    label: 'About Me',
    color: '#2F6FE0',
  },
  contacts: {
    id: 'contacts',
    title: 'Direct Communications',
    tagline: 'Technical publications, code repositories, and internship inquiries',
    description:
      'Cybersecurity Engineering student at ENSAO (Class of 2029) actively seeking an internship in defensive security, SOC / detection engineering, cloud security, or Linux systems security. Browse my technical writeups, inspect repositories, or reach out directly below.',
    stack: ['Open to Internships', 'ENSAO Class of 2029', 'Cybersecurity Engineering', 'Oujda, Morocco', 'Remote / Relocation'],
    position: [6.8, 0, -3.2],
    label: 'Contacts',
    color: '#1198B0',
    isContact: true,
  },
  classified: {
    id: 'classified_intel',
    title: 'Classified Node',
    tagline: 'Diagnostic port and cryptographic telemetry',
    description:
      'Hidden system diagnostic port. Port 443 active for TLS communications. Defensive security through rigorous systems understanding.',
    stack: ['Easter Egg', 'Cryptography', 'Reverse Engineering', 'Port 443'],
    position: [0, 2, -12],
    label: 'Classified',
    color: '#7C3FC4',
    hidden: true,
  },
};

function App() {
  const [activeProject, setActiveProject] = useState<string | null>(null);
  const [selectedBladeId, setSelectedBladeId] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>('decrypting');
  const [webglOK] = useState(isWebGLAvailable);
  const [hasInteracted, setHasInteracted] = useState(false);
  const [githubStats, setGithubStats] = useState<{
    repos: number | null;
    lastPush: string | null;
    status: 'idle' | 'loading' | 'ready' | 'error';
  }>({
    repos: null,
    lastPush: null,
    status: 'idle',
  });
  const [unlockedNodes, setUnlockedNodes] = useState<string[]>([]);

  const openRack = useCallback((id: string, bladeId: string | null = null) => {
    setHasInteracted(true);
    setSelectedBladeId(bladeId);
    setActiveProject(id);
  }, []);

  const closeRack = useCallback(() => {
    setActiveProject(null);
    setSelectedBladeId(null);
  }, []);

  // Global keyboard shortcuts (1, 2, 3) to switch racks when not typing in an input
  useEffect(() => {
    if (phase !== 'main') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === '1') openRack('projects');
      else if (e.key === '2') openRack('about_me');
      else if (e.key === '3') openRack('contacts');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, openRack]);

  // GitHub Fetch
  useEffect(() => {
    if (phase !== 'main') return;

    let isMounted = true;
    const fetchGithubStats = async () => {
      setGithubStats((prev) => ({ ...prev, status: 'loading' }));
      try {
        const repoRes = await fetch('https://api.github.com/users/abdelkafi007');
        if (!repoRes.ok) {
          if (isMounted) setGithubStats((prev) => ({ ...prev, status: 'error' }));
          return;
        }
        const repoData = await repoRes.json();

        let lastPushStr: string | null = null;
        try {
          const eventRes = await fetch('https://api.github.com/users/abdelkafi007/events/public');
          if (eventRes.ok) {
            const eventData = await eventRes.json();
            const pushEvent = Array.isArray(eventData)
              ? eventData.find((e: { type?: string }) => e.type === 'PushEvent')
              : null;
            if (pushEvent?.created_at) {
              const date = new Date(pushEvent.created_at);
              const diffMs = Math.max(0, Date.now() - date.getTime());
              const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
              if (diffHours < 1) lastPushStr = 'just now';
              else if (diffHours < 24) lastPushStr = `${diffHours}h ago`;
              else lastPushStr = `${Math.floor(diffHours / 24)}d ago`;
            }
          }
        } catch {
          // Events endpoint is optional
        }

        if (isMounted) {
          setGithubStats({
            repos: typeof repoData.public_repos === 'number' ? repoData.public_repos : null,
            lastPush: lastPushStr,
            status: 'ready',
          });
        }
      } catch {
        if (isMounted) setGithubStats((prev) => ({ ...prev, status: 'error' }));
      }
    };
    fetchGithubStats();

    return () => {
      isMounted = false;
    };
  }, [phase]);

  const projectCount = PROJECTS_DATA.projects.blades?.length ?? 0;

  return (
    <div className="w-full h-[100dvh] bg-[#0B0C0E] relative overflow-hidden text-[#EDEBE6] font-sans select-none">
      <div className="scanlines pointer-events-none" />
      <div className="noise-overlay pointer-events-none" />
      <div className="vignette pointer-events-none" />

      <ProjectsSummary projects={PROJECTS_DATA} variant="hidden" />

      {webglOK && phase === 'decrypting' && (
        <DecryptingOverlay onComplete={() => setPhase('booting')} />
      )}

      {/* Top Header & Navigation */}
      {phase === 'main' && (
        <>
          {/* Mobile Single-Bar Header (< sm) */}
          {!activeProject && (
            <header className="sm:hidden absolute top-3 inset-x-3 z-20 flex items-center justify-between pointer-events-auto bg-[#17181B]/92 backdrop-blur-md px-3.5 py-2 rounded-lg border border-[#EDEBE6]/10 shadow-lg">
              <div className="flex flex-col">
                <span className="text-xs font-semibold text-[#EDEBE6] tracking-tight">Oumnih Abdelkafi</span>
                <span className="text-[10px] text-[#8C8E93] font-mono">Cybersecurity · ENSAO '29</span>
              </div>
              <nav aria-label="Primary sections" className="flex items-center gap-1.5">
                <button
                  onClick={() => openRack('projects')}
                  className="px-2.5 py-1 rounded bg-[#1F2023] active:bg-[#2A2C31] text-[#EDEBE6]/90 text-[11px] font-mono flex items-center gap-1 border border-[#EDEBE6]/10 transition-colors cursor-pointer"
                >
                  <IconProject className="w-3 h-3 text-[#1F9D6B]" />
                  <span>Projects</span>
                </button>
                <button
                  onClick={() => openRack('about_me')}
                  className="px-2.5 py-1 rounded bg-[#1F2023] active:bg-[#2A2C31] text-[#8C8E93] active:text-[#EDEBE6] text-[11px] font-mono flex items-center gap-1 border border-[#EDEBE6]/08 transition-colors cursor-pointer"
                >
                  <IconUser className="w-3 h-3 text-[#2F6FE0]" />
                  <span>About</span>
                </button>
                <button
                  onClick={() => openRack('contacts')}
                  className="px-2.5 py-1 rounded bg-[#1F2023] active:bg-[#2A2C31] text-[#8C8E93] active:text-[#EDEBE6] text-[11px] font-mono flex items-center gap-1 border border-[#EDEBE6]/08 transition-colors cursor-pointer"
                >
                  <IconSignal className="w-3 h-3 text-[#1198B0]" />
                  <span>Links</span>
                </button>
              </nav>
            </header>
          )}

          {/* Desktop Identity HUD (sm+) */}
          <header className="hidden sm:block absolute top-6 left-6 z-10 pointer-events-none select-none font-sans animate-fade-in">
            <div className="inline-flex items-center gap-2 mb-2 px-2.5 py-1 rounded bg-[#17181B]/85 border border-[#EDEBE6]/10 backdrop-blur-sm">
              <span className="w-1.5 h-1.5 rounded-full bg-[#1F9D6B]" />
              <span className="text-[11px] font-mono text-[#EDEBE6]/85 tracking-wide">
                Open to Cybersecurity Internships
              </span>
            </div>
            <h1 className="text-2xl sm:text-[26px] font-semibold text-[#EDEBE6] tracking-[-0.02em] leading-tight">
              Oumnih Abdelkafi
            </h1>
            <p className="text-xs sm:text-sm text-[#8C8E93] mt-0.5 font-normal">
              Cybersecurity Engineering — ENSAO '29
            </p>
            <div className="mt-2.5 text-xs font-mono text-[#55575C] space-y-0.5 tabular-nums">
              <p>Oujda, Morocco · {projectCount} flagship units</p>
              {githubStats.status === 'ready' && githubStats.repos !== null && (
                <p className="text-[#8C8E93]">
                  {githubStats.repos} public repos{githubStats.lastPush ? ` · pushed ${githubStats.lastPush}` : ''}
                </p>
              )}
            </div>
          </header>

          {/* Desktop Quick Dock (sm+) */}
          {!activeProject && (
            <nav
              aria-label="Server rack navigation"
              className="hidden sm:flex absolute top-6 right-6 z-20 justify-end gap-2 pointer-events-auto animate-fade-in"
            >
              <button
                onClick={() => openRack('projects')}
                className="px-3 py-1.5 rounded-md bg-[#17181B]/95 hover:bg-[#1F2023] active:scale-[0.98] text-[#EDEBE6]/90 hover:text-[#EDEBE6] border border-[#EDEBE6]/12 hover:border-[#1F9D6B]/60 text-xs font-sans font-medium transition-all cursor-pointer flex items-center gap-2 shadow-sm backdrop-blur-sm"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-[#1F9D6B]" />
                <span>Projects</span>
                <span className="font-mono text-[10px] text-[#55575C] tabular-nums">1</span>
              </button>
              <button
                onClick={() => openRack('about_me')}
                className="px-3 py-1.5 rounded-md bg-[#17181B]/95 hover:bg-[#1F2023] active:scale-[0.98] text-[#8C8E93] hover:text-[#EDEBE6] border border-[#EDEBE6]/10 hover:border-[#2F6FE0]/60 text-xs font-sans font-medium transition-all cursor-pointer flex items-center gap-2 shadow-sm backdrop-blur-sm"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-[#2F6FE0]" />
                <span>About</span>
                <span className="font-mono text-[10px] text-[#55575C] tabular-nums">2</span>
              </button>
              <button
                onClick={() => openRack('contacts')}
                className="px-3 py-1.5 rounded-md bg-[#17181B]/95 hover:bg-[#1F2023] active:scale-[0.98] text-[#8C8E93] hover:text-[#EDEBE6] border border-[#EDEBE6]/10 hover:border-[#1198B0]/60 text-xs font-sans font-medium transition-all cursor-pointer flex items-center gap-2 shadow-sm backdrop-blur-sm"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-[#1198B0]" />
                <span>Contacts</span>
                <span className="font-mono text-[10px] text-[#55575C] tabular-nums">3</span>
              </button>
            </nav>
          )}

          {/* Subtle Spatial Guidance Hint (fades after first rack selection) */}
          {!activeProject && !hasInteracted && (
            <div className="hidden sm:flex fixed bottom-[108px] left-1/2 -translate-x-1/2 z-10 pointer-events-none animate-fade-in">
              <div className="px-3 py-1 rounded-md bg-[#17181B]/80 border border-[#EDEBE6]/08 backdrop-blur-sm text-[11px] font-mono text-[#8C8E93] tracking-wide">
                Click any server rack to inspect · Drag to orbit · Keys 1–3
              </div>
            </div>
          )}
        </>
      )}

      {/* 3D Canvas Viewport */}
      <main className="absolute inset-0 z-0 pb-10 sm:pb-16">
        {webglOK ? (
          <SceneErrorBoundary
            fallback={<ProjectsSummary projects={PROJECTS_DATA} variant="visible" />}
          >
            <Canvas camera={{ position: [0, 4, 26], fov: 45 }}>
              <Suspense fallback={null}>
                <Scene
                  onNodeClick={(id: string) => openRack(id)}
                  phase={phase}
                  setPhase={setPhase}
                  activeNodeId={activeProject}
                  nodesData={PROJECTS_DATA}
                  unlockedNodes={unlockedNodes}
                />
              </Suspense>
            </Canvas>
          </SceneErrorBoundary>
        ) : (
          <ProjectsSummary projects={PROJECTS_DATA} variant="visible" />
        )}
      </main>

      {/* Project Details Modal */}
      <TerminalOverlay
        project={activeProject ? PROJECTS_DATA[activeProject] : null}
        activeNodeId={activeProject}
        initialBladeId={selectedBladeId}
        onSelectNode={(id) => openRack(id)}
        onClose={closeRack}
      />

      {/* Interactive CLI at bottom (hidden when a rack is actively opened) */}
      {phase === 'main' && !activeProject && (
        <TerminalCLI
          unlockedNodes={unlockedNodes}
          onUnlock={(id) => setUnlockedNodes((prev) => (prev.includes(id) ? prev : [...prev, id]))}
          setActiveProject={(id) => openRack(id)}
          onOpenBlade={(bladeId) => openRack('projects', bladeId)}
        />
      )}
    </div>
  );
}

export default App;
