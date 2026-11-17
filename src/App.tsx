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

interface ProjectBlade {
  id: string;
  name: string;
  tagline?: string;
  badge: string;
  title: string;
  description: string;
  stack: string[];
  link?: string;
  linkLabel?: string;
}

interface Project {
  id: string;
  title: string;
  tagline?: string;
  description: string;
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
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="6 9 12 15 18 9" />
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
      : 'w-full h-full overflow-y-auto select-text p-4 sm:p-8 max-w-2xl mx-auto text-[#EDEBE6] font-sans';

  return (
    <div className={wrapperClass} aria-hidden={variant === 'hidden' ? undefined : false}>
      <h1 className="text-xl sm:text-2xl font-semibold text-[#EDEBE6] mb-1">Oumnih Abdelkafi</h1>
      <p className="text-xs text-[#8C8E93] mb-6">
        {variant === 'visible'
          ? '3D renderer unavailable — text summary mode active'
          : 'Cybersecurity portfolio — text summary for assistive technology and search engines.'}
      </p>
      {Object.values(projects).map((p) => (
        <section key={p.id} className="mb-6 pb-6 border-b border-[#EDEBE6]/10">
          <h2 className="text-base font-medium text-[#EDEBE6]">{p.title}</h2>
          <p className="text-sm text-[#8C8E93] mt-1 mb-2 leading-relaxed">{p.description}</p>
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
          {p.link && (
            <a href={p.link} target="_blank" rel="noreferrer" className="text-xs text-[#C3352B] hover:underline inline-flex items-center gap-1">
              <span>View project</span>
              <IconArrowUpRight className="w-3 h-3" />
            </a>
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
          Decrypting assets…
        </div>
        <div className="w-56 sm:w-64 h-1 bg-[#1F2023] border border-[#EDEBE6]/10 rounded-full overflow-hidden">
          <div
            className="h-full bg-[#C3352B] transition-all duration-150 rounded-full"
            style={{ width: `${displayProgress}%` }}
          />
        </div>
        <div className="mt-2 text-xs font-mono text-[#8C8E93]">{displayProgress}%</div>
        <div className="mt-4 text-xs font-mono text-[#55575C]">
          Oumnih Abdelkafi · Systems & Security Portfolio
        </div>
      </div>
    </div>
  );
}

function TerminalOverlay({
  project,
  onClose,
}: {
  project: Project | null;
  onClose: () => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  // Default expanded blade is the first blade
  const [expandedBladeId, setExpandedBladeId] = useState<string | null>(null);

  // Initialize or reset expanded blade when active project changes
  useEffect(() => {
    if (project?.blades && project.blades.length > 0) {
      setExpandedBladeId(project.blades[0].id);
    } else {
      setExpandedBladeId(null);
    }
  }, [project?.id]);

  const toggleBlade = useCallback((id: string) => {
    setExpandedBladeId((prev) => (prev === id ? null : id));
  }, []);

  const handleClose = useCallback(() => {
    if (containerRef.current) {
      gsap.to(containerRef.current, {
        y: 20,
        scale: 0.98,
        opacity: 0,
        duration: prefersReducedMotion ? 0.01 : 0.2,
        ease: 'power2.in',
        onComplete: onClose,
      });
    } else {
      onClose();
    }
  }, [onClose]);

  useEffect(() => {
    if (containerRef.current && project) {
      gsap.fromTo(
        containerRef.current,
        { y: 20, scale: 0.98, opacity: 0 },
        {
          y: 0,
          scale: 1,
          opacity: 1,
          duration: prefersReducedMotion ? 0.01 : 0.25,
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

  if (!project) return null;

  const hasBlades = Boolean(project.blades && project.blades.length > 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 lg:justify-end lg:pr-[7%] bg-[#0B0C0E]/75 backdrop-blur-[4px] transition-all overflow-hidden pointer-events-auto"
      onClick={handleClose}
    >
      <div
        ref={containerRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="terminal-title"
        onClick={(e) => e.stopPropagation()}
        className="relative w-full sm:max-w-lg lg:max-w-xl bg-[#121316] border border-neutral-800/90 rounded-lg shadow-xl shadow-black/40 font-sans flex flex-col max-h-[85vh] overflow-hidden"
      >

        {/* Modal Header — Fixed at the top */}
        <div className="flex justify-between items-center px-4 sm:px-5 py-3 border-b border-neutral-800/80 z-10 flex-none bg-[#151619]">
          <div className="flex items-center gap-2">
            <span
              className="w-2 h-2 rounded-full flex-shrink-0"
              style={{ backgroundColor: project.color }}
            />
            <span className="text-xs font-mono text-neutral-300 font-medium tracking-wide">
              {project.label}
            </span>
          </div>
          <button
            ref={closeBtnRef}
            onClick={handleClose}
            aria-label="Close dialog"
            className="w-7 h-7 flex items-center justify-center text-neutral-400 hover:text-[#EDEBE6] hover:bg-neutral-800/80 rounded transition-colors cursor-pointer"
          >
            <IconClose className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body — Vertically scrollable underneath the fixed header */}
        <div className="p-4 sm:p-5 overflow-y-auto custom-scrollbar select-text flex-1 z-10 space-y-4">
          {hasBlades ? (
            /* ============================================================ */
            /* 1 & 2. VERTICAL SERVER BLADE ACCORDION LIST FOR PROJECTS     */
            /* ============================================================ */
            <div className="space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-neutral-800/70">
                <div>
                  <h2 id="terminal-title" className="text-base sm:text-lg font-semibold text-[#EDEBE6] tracking-tight">
                    {project.title}
                  </h2>
                  {project.tagline && (
                    <p className="text-xs text-neutral-400 mt-0.5 font-normal">
                      {project.tagline}
                    </p>
                  )}
                </div>
              </div>

              {/* Vertical List of Server Blades */}
              <div className="space-y-2.5 sm:space-y-3" role="region" aria-label="Server Blades">
                {project.blades!.map((blade, idx) => {
                  const isExpanded = expandedBladeId === blade.id;
                  return (
                    <article
                      key={blade.id}
                      className={`rounded-lg border transition-all duration-200 overflow-hidden ${
                        isExpanded
                          ? 'bg-[#181A1F] border-neutral-700/80 border-l-2 border-l-[#C3352B]'
                          : 'bg-[#141518] border-neutral-800/80 hover:border-neutral-700 hover:bg-[#17181C]'
                      }`}
                    >
                      {/* Blade Header / Trigger Button */}
                      <button
                        type="button"
                        onClick={() => toggleBlade(blade.id)}
                        aria-expanded={isExpanded}
                        className="w-full px-3.5 py-3 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer select-none focus:outline-none"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {/* Simple ordinal number */}
                          <span
                            className={`font-mono text-xs font-medium tracking-wide flex-shrink-0 ${
                              isExpanded ? 'text-[#EDEBE6]' : 'text-neutral-500'
                            }`}
                          >
                            {String(idx + 1).padStart(2, '0')}
                          </span>

                          {/* Project Title */}
                          <span
                            className={`text-sm font-medium tracking-tight truncate ${
                              isExpanded ? 'text-[#EDEBE6]' : 'text-neutral-300'
                            }`}
                          >
                            {blade.name}
                          </span>

                          {/* Architecture / Role Badge */}
                          {blade.badge && (
                            <span className="hidden sm:inline-flex px-2 py-0.5 rounded text-[10px] font-mono bg-neutral-900/90 border border-neutral-800 text-neutral-400">
                              {blade.badge}
                            </span>
                          )}
                        </div>

                        {/* Expand/Collapse Chevron */}
                        <div className="flex items-center gap-2 flex-shrink-0">
                          <IconChevronDown
                            className={`w-4 h-4 text-neutral-500 transition-transform duration-300 ${
                              isExpanded ? 'rotate-180 text-neutral-300' : ''
                            }`}
                          />
                        </div>
                      </button>

                      {/* Accordion Expandable Content (Hardware-accelerated CSS Grid transition) */}
                      <div
                        className={`grid transition-all duration-300 ease-out ${
                          isExpanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0 pointer-events-none'
                        }`}
                      >
                        <div className="overflow-hidden">
                          <div className="px-3.5 pb-4 pt-1.5 border-t border-neutral-800/60 space-y-3">
                            {/* Blade Tagline */}
                            {blade.tagline && (
                              <p className="text-xs text-neutral-400 font-normal leading-relaxed">
                                {blade.tagline}
                              </p>
                            )}

                            {/* Detailed Description */}
                            <p className="text-xs sm:text-sm text-neutral-300/90 leading-relaxed whitespace-pre-line font-sans">
                              {blade.description}
                            </p>

                            {/* Tech Stack Badges (Flex-wrap with compact pills) */}
                            {blade.stack && blade.stack.length > 0 && (
                              <div className="flex flex-wrap gap-1.5">
                                {blade.stack.map((tech) => (
                                    <span
                                      key={tech}
                                      className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-mono bg-neutral-900/90 border border-neutral-800 text-neutral-300"
                                    >
                                      {tech}
                                    </span>
                                  ))}
                              </div>
                            )}

                            {/* GitHub Action Button */}
                            {blade.link && (
                              <div className="pt-1.5">
                                <a
                                  href={blade.link}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-2 px-3.5 py-2 bg-[#C3352B] hover:bg-[#B02F26] active:bg-[#9A2820] text-white font-medium rounded-md text-xs transition-colors cursor-pointer shadow-sm"
                                >
                                  <IconGithub className="w-3.5 h-3.5" />
                                  <span>{blade.linkLabel || 'View on GitHub'}</span>
                                  <IconArrowUpRight className="w-3 h-3 text-white/70" />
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
            /* DEFAULT PANEL VIEW (For About Me & Contacts)                 */
            /* ============================================================ */
            <div className="space-y-4">
              <div>
                <h2 id="terminal-title" className="text-lg font-semibold text-[#EDEBE6] tracking-tight">
                  {project.title}
                </h2>
                {project.tagline && (
                  <p className="text-xs text-neutral-400 mt-0.5 font-normal leading-normal">
                    {project.tagline}
                  </p>
                )}
                {project.stack && project.stack.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-2.5">
                    {project.stack.map((tech) => (
                      <span
                        key={tech}
                        className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-mono bg-neutral-900/90 border border-neutral-800 text-neutral-300"
                      >
                        {tech}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Description */}
              <div className="text-sm text-[#EDEBE6]/85 leading-relaxed font-normal font-sans space-y-4">
                {project.description.split('\n\n').map((paragraph, i) => (
                  <div key={i} className={i > 0 && project.id === 'about_me' ? 'pt-4 border-t border-neutral-800/60' : ''}>
                    <p className="whitespace-pre-line">{paragraph}</p>
                  </div>
                ))}
              </div>

              {/* Action Links */}
              <div className="pt-2">
                {project.link && !project.isContact && (
                  <a
                    href={project.link}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 px-4 py-2 bg-[#C3352B] hover:bg-[#B02F26] text-white font-medium rounded-md text-xs transition-colors cursor-pointer shadow-sm"
                  >
                    <span>View project</span>
                    <IconArrowUpRight className="w-3.5 h-3.5" />
                  </a>
                )}

                {/* Contact Actions: One Primary Accent + Surface-2 Secondary Cards */}
                {project.isContact && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full mt-2">
                    {/* 1. Primary Action: Writeups Platform */}
                    <a
                      href="https://abdelkafi007.github.io/writeups/"
                      target="_blank"
                      rel="noreferrer"
                      className="p-3 bg-[#C3352B] hover:bg-[#B02F26] border border-transparent rounded-lg transition-colors group cursor-pointer flex items-center justify-between shadow-sm"
                    >
                      <div className="flex items-center gap-2.5">
                        <IconShield className="w-4 h-4 text-white" />
                        <div>
                          <div className="text-xs font-medium text-white">CTF writeups</div>
                          <div className="text-[11px] font-mono text-white/80">abdelkafi007.github.io/writeups</div>
                        </div>
                      </div>
                      <IconArrowUpRight className="w-3.5 h-3.5 text-white/90 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                    </a>

                    {/* 2. Secondary Action: GitHub */}
                    <a
                      href="https://github.com/abdelkafi007"
                      target="_blank"
                      rel="noreferrer"
                      className="p-3 bg-[#1A1C21] hover:bg-[#202228] border border-neutral-700/60 hover:border-neutral-600 rounded-lg transition-colors group cursor-pointer flex items-center justify-between"
                    >
                      <div className="flex items-center gap-2.5">
                        <IconGithub className="w-4 h-4 text-[#8C8E93] group-hover:text-[#EDEBE6] transition-colors" />
                        <div>
                          <div className="text-xs font-medium text-[#EDEBE6]">GitHub</div>
                          <div className="text-[11px] font-mono text-neutral-500">@abdelkafi007</div>
                        </div>
                      </div>
                      <IconArrowUpRight className="w-3.5 h-3.5 text-neutral-500 group-hover:text-[#EDEBE6] transition-colors" />
                    </a>

                    {/* 3. Secondary Action: LinkedIn */}
                    <a
                      href="https://linkedin.com/in/abdelkafi-oumnih-91b37b32b/"
                      target="_blank"
                      rel="noreferrer"
                      className="p-3 bg-[#1A1C21] hover:bg-[#202228] border border-neutral-700/60 hover:border-neutral-600 rounded-lg transition-colors group cursor-pointer flex items-center justify-between"
                    >
                      <div className="flex items-center gap-2.5">
                        <IconLinkedin className="w-4 h-4 text-[#8C8E93] group-hover:text-[#EDEBE6] transition-colors" />
                        <div>
                          <div className="text-xs font-medium text-[#EDEBE6]">LinkedIn</div>
                          <div className="text-[11px] font-mono text-neutral-500">in/abdelkafi-oumnih</div>
                        </div>
                      </div>
                      <IconArrowUpRight className="w-3.5 h-3.5 text-neutral-500 group-hover:text-[#EDEBE6] transition-colors" />
                    </a>

                    {/* 4. Secondary Action: Direct Email */}
                    <a
                      href="mailto:oumnihabdelkafi0@gmail.com"
                      className="p-3 bg-[#1A1C21] hover:bg-[#202228] border border-neutral-700/60 hover:border-neutral-600 rounded-lg transition-colors group cursor-pointer flex items-center justify-between"
                    >
                      <div className="flex items-center gap-2.5">
                        <IconMail className="w-4 h-4 text-[#8C8E93] group-hover:text-[#EDEBE6] transition-colors" />
                        <div>
                          <div className="text-xs font-medium text-[#EDEBE6]">Email</div>
                          <div className="text-[11px] font-mono text-neutral-500">oumnihabdelkafi0@gmail.com</div>
                        </div>
                      </div>
                      <IconArrowUpRight className="w-3.5 h-3.5 text-neutral-500 group-hover:text-[#EDEBE6] transition-colors" />
                    </a>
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
}: {
  onUnlock: (code: string) => void;
  unlockedNodes: string[];
  setActiveProject: (id: string) => void;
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
    const parts = cmd.split(' ');
    const base = parts[0].toLowerCase();
    
    let out: string[] = [];
    if (base === 'help') {
      out = ['Available commands: projects, about, contacts, writeups, github, linkedin, email, ls, cat <rack>, clear, help'];
    } else if (base === 'ls') {
      out = ['projects/   [SentinelSOC · Minecraft Server · OverTheWire]', 'about_me/   [Dossier · Competencies · ENSAO Class of 2029]', 'contacts/   [Writeups Site · GitHub · LinkedIn · Email]'];
    } else if (base === 'whoami' || base === 'about') {
      out = [
        'Oumnih Abdelkafi (abdelkafi007) // LEVIATHAN',
        '19 y/o Cybersecurity Engineering Student at ENSAO (Class of 2029)',
        'Where I Excel: Defensive Security Architecture, Log Normalization & SIEM Telemetry, Linux Systems Administration',
        'Focus: Threat Hunting, Incident Detection, Vulnerability Research',
        'Daily Driver: Zorin OS / Debian Linux (Kernel 6.8+)',
      ];
      setActiveProject('about_me');
    } else if (base === 'projects' || base === 'proj') {
      out = ['Opening Projects Bay: SentinelSOC, Minecraft Server, OverTheWire Bandit...'];
      setActiveProject('projects');
    } else if (base === 'contact' || base === 'contacts') {
      out = [
        'Uplinks: Writeups Platform, GitHub, LinkedIn, Email',
        'Direct Link: https://abdelkafi007.github.io/writeups/'
      ];
      setActiveProject('contacts');
    } else if (base === 'writeups') {
      out = [
        'Opening CTF writeups platform: https://abdelkafi007.github.io/writeups/',
        'Hosting: HTB Reactor, Enigma CVE, OverTheWire Bandit (0-34)'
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
    <div className="fixed bottom-0 left-0 w-full bg-[#17181B]/95 backdrop-blur-md border-t border-[#EDEBE6]/10 font-mono text-xs sm:text-sm z-30 flex flex-col pointer-events-auto transition-all shadow-lg">
      
      {/* Mobile Collapse / Toggle Bar */}
      <div className="flex items-center justify-between px-3.5 py-2 bg-[#1F2023] border-b border-[#EDEBE6]/08 text-xs">
        <div className="flex items-center gap-2">
          <span className="w-1.5 h-1.5 rounded-full bg-[#1F9D6B]" />
          <span className="text-[#8C8E93] font-medium tracking-normal">
            guest@oumnih:~
          </span>
        </div>

        {/* Quick Command Chips for Fast Mobile Tap */}
        <div className="flex sm:hidden items-center gap-1.5 overflow-x-auto custom-scrollbar max-w-[65vw]">
          <button
            onClick={() => executeCommand('whoami')}
            className="px-2 py-0.5 rounded bg-[#17181B] hover:bg-[#25272B] text-[#8C8E93] hover:text-[#EDEBE6] border border-[#EDEBE6]/08 text-[11px] cursor-pointer whitespace-nowrap transition-colors"
          >
            whoami
          </button>
          <button
            onClick={() => executeCommand('ls')}
            className="px-2 py-0.5 rounded bg-[#17181B] hover:bg-[#25272B] text-[#8C8E93] hover:text-[#EDEBE6] border border-[#EDEBE6]/08 text-[11px] cursor-pointer whitespace-nowrap transition-colors"
          >
            ls
          </button>
          <button
            onClick={() => executeCommand('help')}
            className="px-2 py-0.5 rounded bg-[#17181B] hover:bg-[#25272B] text-[#8C8E93] hover:text-[#EDEBE6] border border-[#EDEBE6]/08 text-[11px] cursor-pointer whitespace-nowrap transition-colors"
          >
            help
          </button>
          <button
            onClick={() => setIsCollapsed(!isCollapsed)}
            className="px-2 py-0.5 rounded bg-[#17181B] hover:bg-[#25272B] text-[#8C8E93] hover:text-[#EDEBE6] border border-[#EDEBE6]/08 text-[11px] cursor-pointer whitespace-nowrap ml-1 transition-colors"
          >
            {isCollapsed ? 'Expand' : 'Hide'}
          </button>
        </div>
      </div>

      {!isCollapsed && (
        <div className="p-3 sm:p-4">
          <div className="max-h-20 sm:max-h-28 overflow-y-auto mb-2 custom-scrollbar text-xs space-y-1.5">
            {log.map((entry, i) => (
              <div key={i} className="mb-1">
                <div className="text-[#8C8E93] font-medium">guest@oumnih:~$ {entry.cmd}</div>
                {entry.out.map((line, j) => (
                  <div key={j} className="ml-2 whitespace-pre-wrap text-[#EDEBE6]/85 font-mono">
                    {line}
                  </div>
                ))}
              </div>
            ))}
            <div ref={bottomRef} />
          </div>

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
              placeholder="Type 'help', 'whoami', 'writeups', or 'ls'..."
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
  const clonedScene = useMemo(() => scene.clone(), [scene]);

  useEffect(() => {
    clonedScene.traverse((child: any) => {
      if (child.isMesh) {
        child.material = child.material.clone();
        child.material.envMapIntensity = 2.0;

        if (isActive) {
          // Category color active-state signal
          child.material.emissive = new THREE.Color(color);
          child.material.emissiveIntensity = 0.6;
        } else if (hovered) {
          // Hover state: signature red accent
          child.material.emissive = new THREE.Color('#C3352B');
          child.material.emissiveIntensity = 0.35;
        } else {
          child.material.emissiveIntensity = 0;
        }
      }
    });
  }, [clonedScene, hovered, isActive, color]);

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
  onClick,
  isActive,
}: {
  position: [number, number, number];
  color?: string;
  label: string;
  onClick: () => void;
  isActive: boolean;
}) {
  const [hovered, setHover] = useState(false);
  const meshRef = useRef<THREE.Group>(null);
  const basePos = useMemo(() => new THREE.Vector3(...position), [position]);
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
    const targetPos = new THREE.Vector3().copy(basePos);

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

      {/* Floating 2D Label - Simple border/opacity shift, NO duplicate neon glow */}
      <Html position={[0, 2.2, 0]} center style={{ pointerEvents: 'auto' }}>
        <button
          onClick={(e) => {
            e.stopPropagation();
            onClick();
          }}
          className={`font-mono text-xs px-2.5 py-1 bg-[#17181B]/95 border transition-all duration-200 whitespace-nowrap cursor-pointer rounded select-none
          ${isActive ? 'opacity-0 scale-75 pointer-events-none' : 'opacity-100 scale-100'} 
          ${hovered ? 'border-[#C3352B] text-[#EDEBE6]' : 'border-[#EDEBE6]/15 text-[#8C8E93] hover:border-[#EDEBE6]/30 hover:text-[#EDEBE6]'}`}
        >
          {label}
        </button>
      </Html>
    </group>
  );
}

function FallingLaptop({ onBoot }: { onBoot: () => void }) {
  const { scene } = useGLTF('/laptop.glb');
  const clonedScene = useMemo(() => scene.clone(), [scene]);
  const laptopRef = useRef<THREE.Group>(null);
  const [hovered, setHover] = useState(false);

  useEffect(() => {
    clonedScene.traverse((child: any) => {
      if (child.isMesh) {
        child.material = child.material.clone();
        child.material.envMapIntensity = 2.5;

        if (hovered) {
          child.material.emissive = new THREE.Color('#C3352B');
          child.material.emissiveIntensity = 0.5;
        } else {
          child.material.emissiveIntensity = 0;
        }
      }
    });
  }, [clonedScene, hovered]);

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

      {/* Boot Button / Prompt - Restrained and elegant */}
      <Html position={[0, -2.2, 0]} center style={{ pointerEvents: 'auto' }}>
        <button
          onClick={(e) => {
            e.stopPropagation();
            onBoot();
          }}
          className={`font-sans text-xs sm:text-sm px-6 sm:px-7 py-2.5 sm:py-3 bg-[#17181B]/95 border transition-all duration-200 whitespace-nowrap cursor-pointer rounded-md select-none shadow-xl
          ${hovered ? 'border-[#C3352B] text-[#EDEBE6]' : 'border-[#EDEBE6]/20 text-[#EDEBE6]/90 hover:border-[#EDEBE6]/40'}`}
        >
          Initialize system →
        </button>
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

  const handleBoot = () => {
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
  };
  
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
    tagline: 'Defensive software, infrastructure daemons, and CTF exploit solutions',
    description:
      'Core defensive software, infrastructure daemons, and CTF exploit solutions. Select a blade server unit below to inspect architecture, threat detection logic, and source code.',
    stack: ['NIDS Forensics', 'Cloud IAM Reachability', 'Microjail', 'SentinelSOC', 'SSH Honeypot', 'Threat Intel', 'Linux / Docker'],
    position: [-6.8, 0, -3.2],
    label: 'Projects',
    color: '#1F9D6B',
    blades: [
      {
        id: 'nids_forensics_lab',
        name: 'NIDS & Traffic Forensics Lab',
        tagline: 'Suricata & Zeek passive network intrusion detection and packet forensics',
        badge: 'Network Security',
        title: 'NIDS & Network Traffic Forensics Lab',
        description:
          'An end-to-end network intrusion detection and deep packet forensic investigation laboratory. Deployed on a stealth promiscuous Linux tap interface with zero-copy AF-PACKET ring buffers and tuned NIC offloads. Configured Suricata 8 with 6 custom detection rules mapped to MITRE ATT&CK & OWASP, integrated Zeek 9 for protocol state extraction, and carved unencrypted C2 stager binaries directly from PCAP streams via Wireshark.',
        stack: ['Suricata 8', 'Zeek NSM', 'Linux Promisc Tap', 'AF-PACKET', 'Wireshark Carving', 'MITRE ATT&CK'],
        link: 'https://github.com/abdelkafi007/NIDS-Forensics-Lab',
        linkLabel: 'View on GitHub',
      },
      {
        id: 'cloud_iam_reachability',
        name: 'Cloud IAM Reachability Engine',
        tagline: 'Identity and Access Management reachability analyzer',
        badge: 'Cloud Security',
        title: 'Cloud IAM Reachability Engine',
        description:
          'A security tool designed to analyze and graph Identity and Access Management (IAM) reachability in cloud environments. Helps in identifying misconfigurations, privilege escalation paths, and auditing cloud identities effectively.',
        stack: ['Cloud Security', 'IAM', 'Privilege Escalation', 'Auditing'],
        link: 'https://github.com/abdelkafi007/cloud-iam-reachability-engine',
        linkLabel: 'View on GitHub',
      },
      {
        id: 'microjail',
        name: 'Microjail',
        tagline: 'Minimal Linux container runtime in C',
        badge: 'Systems Programming',
        title: 'Microjail',
        description:
          'A minimal, OCI-inspired Linux container runtime written from scratch in C. Isolates processes using namespaces, pivot_root, cgroups v2 resource limits, and a seccomp-BPF syscall firewall.',
        stack: ['C', 'Linux Namespaces', 'cgroups v2', 'seccomp-BPF', 'Container Runtime'],
        link: 'https://github.com/abdelkafi007/microjail',
        linkLabel: 'View on GitHub',
      },
      {
        id: 'sentinelsoc',
        name: 'SentinelSOC',
        tagline: 'Threat ingestion and SIEM engine',
        badge: 'SIEM Engine',
        title: 'SentinelSOC',
        description:
          'A modular, lightweight Security Operations Center framework written in Python. Ingests Linux authentication logs, normalizes event streams, detects brute force and privilege escalation anomalies, and emits actionable alerts with zero third-party cloud telemetry. Engineered to run efficiently on low-spec Linux edge servers.',
        stack: ['Python 3.11', 'SIEM Engine', 'auth.log Normalizer', 'Threat Detection', 'Alert Automation'],
        link: 'https://github.com/abdelkafi007/SentinelSOC',
        linkLabel: 'View on GitHub',
      },
      {
        id: 'ssh_honeypot',
        name: 'SSH Honeypot',
        tagline: 'Adversary deception, intrusion telemetry, and threat intelligence collection',
        badge: 'Deception Engineering',
        title: 'SSH Honeypot',
        description:
          'An interactive, containerized SSH honeypot deployment utilizing Cowrie on Debian Bookworm. Emulates an authentic Linux userland to deceive adversaries, capturing brute-force authentication velocity, cryptographic HASSH fingerprints, real-time TTY session replays, and isolated malware payloads.',
        stack: ['Cowrie', 'Docker', 'Debian Bookworm', 'HASSH', 'Threat Intelligence', 'TTY Stream Capture'],
        link: 'https://github.com/abdelkafi007/SSH-Honeypot',
        linkLabel: 'View on GitHub',
      },
      {
        id: 'threat_intel',
        name: 'Threat Intel Triage',
        tagline: 'Async CLI for SOC analysts — VirusTotal & AbuseIPDB triage',
        badge: 'SOC Tooling',
        title: 'Threat Intel Triage CLI',
        description:
          'A fast, automated command-line tool built for SOC analysts. Automatically classifies indicators (IPv4, Domain, MD5, SHA256), queries VirusTotal and AbuseIPDB asynchronously, and outputs a color-coded verdict table (CRITICAL / SUSPICIOUS / SAFE) based on a custom scoring engine. Zero manual tab-switching.',
        stack: ['Python 3', 'httpx & asyncio', 'Typer & Rich', 'VirusTotal API', 'AbuseIPDB API'],
        link: 'https://github.com/abdelkafi007/Threat-Intel',
        linkLabel: 'View on GitHub',
      },
      {
        id: 'mc_server',
        name: 'Minecraft Server',
        tagline: 'Automated game server infrastructure and RCON orchestration',
        badge: 'Infrastructure',
        title: 'Minecraft Server Infrastructure',
        description:
          'Engineered a robust Linux game server deployment pipeline. Features automated startup scripts, remote execution via authenticated RCON protocol socket, systemd process isolation for daemon management, and scheduled backup rotation.',
        stack: ['Linux Systemd', 'RCON Protocol', 'Daemon Management', 'Node.js / Express', 'Bash Automation'],
        link: 'https://github.com/abdelkafi007/mcserver-dashboard',
        linkLabel: 'View on GitHub',
      },
      {
        id: 'overthewire',
        name: 'OverTheWire Bandit',
        tagline: 'Linux wargame walkthrough and privilege escalation (levels 0–34)',
        badge: 'Wargame',
        title: 'OverTheWire: Bandit',
        description:
          'Detailed writeups and walkthroughs covering all 34 levels of the OverTheWire Bandit wargame. Demonstrates practical mastery of Linux command-line tools, file permissions, network socket interaction, SSH tunneling, cron exploitation, and setuid privilege escalation without shortcuts.',
        stack: ['Linux CLI', 'SUID PrivEsc', 'SSH Tunneling', 'Cron Exploitation', '100% Solved'],
        link: 'https://github.com/abdelkafi007/OverTheWire-Bandit-Writeups',
        linkLabel: 'View on GitHub',
      },
    ],
  },
  about_me: {
    id: 'about_me',
    title: 'Oumnih Abdelkafi',
    tagline: 'Technical dossier and core competencies',
    description:
      'I am Oumnih Abdelkafi, a 19-year-old Cybersecurity Engineering student at ENSAO (École Nationale des Sciences Appliquées d\'Oujda, Morocco), pursuing a State Engineering Degree in Cybersecurity & Distributed Information Systems (Class of 2029).\n\nWhere I excel:\n• Defensive Security & SOC Operations: Threat detection logic, parsing and normalizing security event logs (auth.log, syslogs, journald), anomaly heuristics, and automated incident containment.\n• Linux Kernel & Systems Administration: Daily driver: Zorin OS / Debian Linux (Kernel 6.8+). POSIX shell automation, systemd daemonization, process isolation, iptables firewall rules, auditd tracking, and Fail2ban security jails.\n• Vulnerability Analysis & CTF Research: Systematic vulnerability research, SSH attack mitigation, SUID/cron privilege escalation, and reproducible exploit verification.',
    stack: [
      'ENSAO Class of 2029',
      'State Engineering Degree',
      'Defensive Security Architecture',
      'SIEM Event Normalization',
      'Linux / Zorin OS / Debian',
      'POSIX Shell & Python',
      'Threat Hunting & PrivEsc',
    ],
    position: [0, 0, -5.5],
    label: 'About Me',
    color: '#2F6FE0',
  },
  contacts: {
    id: 'contacts',
    title: 'Direct Communications',
    tagline: 'Technical publications, code repositories, and inquiries',
    description:
      '19-year-old Cybersecurity Engineering student at ENSAO (Class of 2029) actively seeking an internship in cybersecurity, SOC analysis, systems engineering, or technical security research. Access my live CTF writeups platform, review my code repositories, or initiate direct contact below.',
    stack: ['Available for Internship', 'ENSAO Class of 2029', 'Cybersecurity Engineering', 'Oujda / Morocco', 'Remote / Relocation'],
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
  const [phase, setPhase] = useState<Phase>('decrypting');
  const [webglOK] = useState(isWebGLAvailable);
  const [githubStats, setGithubStats] = useState<{ repos: number | null; lastPush: string | null }>({
    repos: null,
    lastPush: null,
  });
  const [unlockedNodes, setUnlockedNodes] = useState<string[]>([]);
  
  // GitHub Fetch
  useEffect(() => {
    if (phase !== 'main') return;
    
    let isMounted = true;
    const fetchGithubStats = async () => {
      try {
        const repoRes = await fetch('https://api.github.com/users/abdelkafi007');
        if (!repoRes.ok) return;
        const repoData = await repoRes.json();
        
        const eventRes = await fetch('https://api.github.com/users/abdelkafi007/events/public');
        if (!eventRes.ok) return;
        const eventData = await eventRes.json();
        
        const pushEvent = eventData.find((e: any) => e.type === 'PushEvent');
        let lastPushStr = null;
        if (pushEvent) {
          const date = new Date(pushEvent.created_at);
          const diffMs = Date.now() - date.getTime();
          const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
          if (diffHours < 24) lastPushStr = `${diffHours}h ago`;
          else lastPushStr = `${Math.floor(diffHours / 24)}d ago`;
        }
        
        if (isMounted) {
          setGithubStats({ repos: repoData.public_repos, lastPush: lastPushStr });
        }
      } catch (e) {
        // Fail gracefully
      }
    };
    fetchGithubStats();
    
    return () => {
      isMounted = false;
    };
  }, [phase]);

  return (
    <div className="w-full h-[100dvh] bg-[#0B0C0E] relative overflow-hidden text-[#EDEBE6] font-sans select-none">
      <div className="scanlines pointer-events-none" />
      <div className="vignette pointer-events-none" />

      <ProjectsSummary projects={PROJECTS_DATA} variant="hidden" />

      {webglOK && phase === 'decrypting' && (
        <DecryptingOverlay onComplete={() => setPhase('booting')} />
      )}

      {/* Top Header & Navigation */}
      {phase === 'main' && (
        <>
          {/* Mobile Single-Bar Header (< sm) — No overlapping, no crowding */}
          {!activeProject && (
            <header className="sm:hidden absolute top-3 inset-x-3 z-20 flex items-center justify-between pointer-events-auto bg-[#17181B]/90 backdrop-blur-md px-3.5 py-2 rounded-lg border border-[#EDEBE6]/10 shadow-lg">
              <div className="flex flex-col">
                <span className="text-xs font-semibold text-[#EDEBE6] tracking-tight">Oumnih Abdelkafi</span>
                <span className="text-[10px] text-[#8C8E93] font-mono">Cybersecurity · ENSAO '29</span>
              </div>
              <nav className="flex items-center gap-1.5">
                <button
                  onClick={() => setActiveProject('projects')}
                  className="px-2.5 py-1 rounded bg-[#1F2023] active:bg-[#2A2C31] text-[#8C8E93] active:text-[#EDEBE6] text-[11px] font-mono flex items-center gap-1 border border-[#EDEBE6]/08 transition-colors cursor-pointer"
                >
                  <IconProject className="w-3 h-3 text-[#8C8E93]" />
                  <span>Projects</span>
                </button>
                <button
                  onClick={() => setActiveProject('about_me')}
                  className="px-2.5 py-1 rounded bg-[#1F2023] active:bg-[#2A2C31] text-[#8C8E93] active:text-[#EDEBE6] text-[11px] font-mono flex items-center gap-1 border border-[#EDEBE6]/08 transition-colors cursor-pointer"
                >
                  <IconUser className="w-3 h-3 text-[#8C8E93]" />
                  <span>About</span>
                </button>
                <button
                  onClick={() => setActiveProject('contacts')}
                  className="px-2.5 py-1 rounded bg-[#1F2023] active:bg-[#2A2C31] text-[#8C8E93] active:text-[#EDEBE6] text-[11px] font-mono flex items-center gap-1 border border-[#EDEBE6]/08 transition-colors cursor-pointer"
                >
                  <IconSignal className="w-3 h-3 text-[#8C8E93]" />
                  <span>Links</span>
                </button>
              </nav>
            </header>
          )}

          {/* Desktop Identity HUD (sm+) */}
          <div className="hidden sm:block absolute top-6 left-6 z-10 pointer-events-none select-none font-sans animate-fade-in">
            <h1 className="text-xl sm:text-2xl font-semibold text-[#EDEBE6] tracking-tight">
              Oumnih Abdelkafi
            </h1>
            <p className="text-xs sm:text-sm text-[#8C8E93] mt-0.5 font-normal">
              Cybersecurity Engineering — ENSAO '29
            </p>
            <div className="mt-2 text-xs font-mono text-[#55575C] space-y-0.5">
              <p>Oujda, Morocco</p>
              <p className="text-[#8C8E93]">
                {githubStats.repos !== null
                  ? `${githubStats.repos} public repos${githubStats.lastPush ? ` · pushed ${githubStats.lastPush}` : ''}`
                  : 'GitHub stats unavailable'}
              </p>
            </div>
          </div>

          {/* Desktop Quick Dock (sm+) */}
          {!activeProject && (
            <div className="hidden sm:flex absolute top-6 right-6 z-20 justify-end gap-2 pointer-events-auto">
              <button
                onClick={() => setActiveProject('projects')}
                className="px-3 py-1.5 rounded bg-[#17181B] hover:bg-[#1F2023] active:scale-[0.97] text-[#8C8E93] hover:text-[#EDEBE6] border border-[#EDEBE6]/08 hover:border-[#EDEBE6]/18 text-xs font-sans font-medium transition-all cursor-pointer flex items-center gap-1.5 shadow-sm"
              >
                <IconProject className="w-3.5 h-3.5 text-[#8C8E93]" />
                <span>Projects</span>
              </button>
              <button
                onClick={() => setActiveProject('about_me')}
                className="px-3 py-1.5 rounded bg-[#17181B] hover:bg-[#1F2023] active:scale-[0.97] text-[#8C8E93] hover:text-[#EDEBE6] border border-[#EDEBE6]/08 hover:border-[#EDEBE6]/18 text-xs font-sans font-medium transition-all cursor-pointer flex items-center gap-1.5 shadow-sm"
              >
                <IconUser className="w-3.5 h-3.5 text-[#8C8E93]" />
                <span>About</span>
              </button>
              <button
                onClick={() => setActiveProject('contacts')}
                className="px-3 py-1.5 rounded bg-[#17181B] hover:bg-[#1F2023] active:scale-[0.97] text-[#8C8E93] hover:text-[#EDEBE6] border border-[#EDEBE6]/08 hover:border-[#EDEBE6]/18 text-xs font-sans font-medium transition-all cursor-pointer flex items-center gap-1.5 shadow-sm"
              >
                <IconSignal className="w-3.5 h-3.5 text-[#8C8E93]" />
                <span>Contacts</span>
              </button>
            </div>
          )}
        </>
      )}

      {/* Close Button - Clean, Sentence Case, Line Icon */}
      {activeProject && (
        <div className="absolute top-3 right-3 sm:top-6 sm:right-6 z-50 animate-fade-in pointer-events-auto">
          <button
            onClick={() => setActiveProject(null)}
            className="px-3 py-1.5 rounded bg-[#17181B] hover:bg-[#1F2023] active:scale-[0.97] text-[#8C8E93] hover:text-[#EDEBE6] border border-[#EDEBE6]/15 hover:border-[#EDEBE6]/30 text-xs sm:text-sm font-sans font-medium transition-all cursor-pointer flex items-center gap-1.5 shadow-md"
          >
            <IconClose className="w-3.5 h-3.5" />
            <span>Close</span>
          </button>
        </div>
      )}

      {/* 3D Canvas Viewport */}
      <div className="absolute inset-0 z-0 pb-10 sm:pb-16">
        {webglOK ? (
          <SceneErrorBoundary
            fallback={<ProjectsSummary projects={PROJECTS_DATA} variant="visible" />}
          >
            <Canvas camera={{ position: [0, 4, 26], fov: 45 }}>
              <Suspense fallback={null}>
                <Scene
                  onNodeClick={(id: string) => setActiveProject(id)}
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
      </div>

      {/* Project Details Modal */}
      <TerminalOverlay
        project={activeProject ? PROJECTS_DATA[activeProject] : null}
        onClose={() => setActiveProject(null)}
      />
      
      {/* Interactive CLI at bottom (hidden when a rack is actively opened) */}
      {phase === 'main' && !activeProject && (
        <TerminalCLI 
          unlockedNodes={unlockedNodes}
          onUnlock={(id) => setUnlockedNodes((prev) => [...prev, id])}
          setActiveProject={setActiveProject}
        />
      )}
    </div>
  );
}

export default App;
