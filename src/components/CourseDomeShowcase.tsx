import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  LayoutGrid,
  Orbit,
  ArrowRight,
} from 'lucide-react';
import { Course } from '../types';

interface CourseDomeShowcaseProps {
  courses: Course[];
  onSelectCourse: (courseId: string) => void;
  onSeeAllCourses?: () => void;
  renderCategoryIcon: (courseName: string) => React.ReactNode;
}

const FALLBACK_COURSE_IMG =
  'https://images.unsplash.com/photo-1517694712202-14dd9538aa97?q=80&w=800&auto=format&fit=crop';

export const CourseDomeShowcase: React.FC<CourseDomeShowcaseProps> = ({
  courses,
  onSelectCourse,
  onSeeAllCourses,
  renderCategoryIcon,
}) => {
  const [viewMode, setViewMode] = useState<'dome' | 'grid'>('grid');
  const [activeIndex, setActiveIndex] = useState(0);
  const [renderOffset, setRenderOffset] = useState(0);
  const [isAutoOrbit, setIsAutoOrbit] = useState(true);
  const [isHovered, setIsHovered] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [stageWidth, setStageWidth] = useState(640);

  const stageRef = useRef<HTMLDivElement>(null);
  const targetOffsetRef = useRef(0);
  const currentOffsetRef = useRef(0);
  const isPointerDownRef = useRef(false);
  const dragStartXRef = useRef(0);
  const dragStartOffsetRef = useRef(0);
  const didDragRef = useRef(false);
  const rafRef = useRef<number | null>(null);

  const count = courses.length;

  // Keep active index valid when course count changes
  useEffect(() => {
    if (count > 0 && activeIndex >= count) {
      setActiveIndex(0);
      targetOffsetRef.current = 0;
      currentOffsetRef.current = 0;
      setRenderOffset(0);
    }
  }, [count, activeIndex]);

  // Measure stage width for responsive 3D dome radius
  useEffect(() => {
    const updateWidth = () => {
      if (stageRef.current) {
        setStageWidth(stageRef.current.clientWidth || 640);
      }
    };
    updateWidth();
    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, [viewMode]);

  // Smooth spring/lerp animation loop for 3D dome rotation
  useEffect(() => {
    if (viewMode !== 'dome' || count === 0) return;

    const tick = () => {
      const diff = targetOffsetRef.current - currentOffsetRef.current;
      if (Math.abs(diff) > 0.0008) {
        currentOffsetRef.current += diff * 0.14;
        setRenderOffset(currentOffsetRef.current);
      } else if (currentOffsetRef.current !== targetOffsetRef.current) {
        currentOffsetRef.current = targetOffsetRef.current;
        setRenderOffset(currentOffsetRef.current);
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [viewMode, count]);

  // Gentle auto-orbit when idle
  useEffect(() => {
    if (viewMode !== 'dome' || !isAutoOrbit || isHovered || isDragging || count <= 1) {
      return;
    }
    const timer = window.setInterval(() => {
      targetOffsetRef.current += 1;
      const nextIdx = ((Math.round(targetOffsetRef.current) % count) + count) % count;
      setActiveIndex(nextIdx);
    }, 3600);
    return () => window.clearInterval(timer);
  }, [viewMode, isAutoOrbit, isHovered, isDragging, count]);

  const stepBy = useCallback(
    (delta: number) => {
      if (count <= 1) return;
      targetOffsetRef.current = Math.round(targetOffsetRef.current) + delta;
      const nextIdx = ((Math.round(targetOffsetRef.current) % count) + count) % count;
      setActiveIndex(nextIdx);
    },
    [count]
  );

  const jumpToCourse = useCallback(
    (targetIdx: number) => {
      if (count === 0) return;
      const currentWrapped = ((Math.round(targetOffsetRef.current) % count) + count) % count;
      let diff = targetIdx - currentWrapped;
      if (diff > count / 2) diff -= count;
      if (diff < -count / 2) diff += count;
      targetOffsetRef.current = Math.round(targetOffsetRef.current) + diff;
      setActiveIndex(targetIdx);
    },
    [count]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (count <= 1 || viewMode !== 'dome') return;
    // Do not hijack button clicks inside cards/controls
    if ((e.target as HTMLElement).closest('button')) return;
    isPointerDownRef.current = true;
    didDragRef.current = false;
    dragStartXRef.current = e.clientX;
    dragStartOffsetRef.current = targetOffsetRef.current;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isPointerDownRef.current || viewMode !== 'dome') return;
    const dx = e.clientX - dragStartXRef.current;
    if (!didDragRef.current) {
      if (Math.abs(dx) <= 8) return;
      didDragRef.current = true;
      setIsDragging(true);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore if capture is unavailable
      }
    }
    const sensitivity = Math.max(180, stageWidth * 0.42);
    const nextOffset = dragStartOffsetRef.current - dx / sensitivity;
    targetOffsetRef.current = nextOffset;
    const wrapped = ((Math.round(nextOffset) % count) + count) % count;
    setActiveIndex(wrapped);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isPointerDownRef.current) return;
    isPointerDownRef.current = false;
    const wasDragging = didDragRef.current;
    setIsDragging(false);
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore if pointer already released
    }
    if (wasDragging) {
      // Snap smoothly to nearest card
      const snapped = Math.round(targetOffsetRef.current);
      targetOffsetRef.current = snapped;
      const wrapped = ((snapped % count) + count) % count;
      setActiveIndex(wrapped);
      window.setTimeout(() => {
        didDragRef.current = false;
      }, 0);
    }
  };

  const getWrappedDelta = (idx: number, offset: number) => {
    if (count === 0) return 0;
    let delta = idx - (((offset % count) + count) % count);
    if (delta > count / 2) delta -= count;
    if (delta < -count / 2) delta += count;
    return delta;
  };

  const activeCourse = courses[activeIndex] || courses[0];
  const radiusX = stageWidth < 460 ? 150 : stageWidth < 600 ? 195 : 235;
  const stepAngleDeg = count <= 3 ? 44 : count <= 5 ? 40 : 36;

  return (
    <div
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className="bg-slate-50/70 dark:bg-zinc-900/70 border border-slate-200/60 dark:border-zinc-800 p-4 sm:p-6 rounded-3xl shadow-lg relative flex flex-col justify-between h-full overflow-hidden"
    >
      {/* Subtle Architectural Dome Radial Atmosphere */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden rounded-3xl"
      >
        <div
          className="absolute -top-24 left-1/2 -translate-x-1/2 w-[135%] h-[340px] rounded-[100%] border border-indigo-500/10 bg-gradient-to-b from-indigo-500/[0.04] via-sky-500/[0.02] to-transparent"
        />
        <div
          className="absolute bottom-14 left-1/2 -translate-x-1/2 w-[110%] h-[160px] rounded-[100%] border border-slate-300/35 dark:border-zinc-700/30"
        />
        <div
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-80 h-80 rounded-full bg-indigo-500/[0.05] blur-3xl"
        />
      </div>

      {/* Header Row — aligned at exact level with right-hand card header */}
      <div className="relative z-10">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2.5">
            <h3 className="text-md font-bold text-[#1D1D1F] dark:text-white tracking-tight">
              Interactive Cohort Dome
            </h3>
            <span className="text-[9.5px] bg-transparent border border-indigo-500/40 text-indigo-600 dark:text-indigo-400 font-bold px-2.5 py-0.5 rounded-md uppercase tracking-wider">
              {count} {count === 1 ? 'Course' : 'Cohorts'}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {viewMode === 'dome' && count > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => setIsAutoOrbit((v) => !v)}
                  title={isAutoOrbit ? 'Pause dome orbit' : 'Resume dome orbit'}
                  className="p-1.5 rounded-lg bg-white/90 dark:bg-zinc-800 border border-slate-200/80 dark:border-zinc-700 text-slate-600 dark:text-zinc-300 hover:text-indigo-600 hover:border-indigo-300 transition-colors cursor-pointer shadow-2xs"
                >
                  {isAutoOrbit ? (
                    <Pause className="w-3.5 h-3.5" />
                  ) : (
                    <Play className="w-3.5 h-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => stepBy(-1)}
                  aria-label="Previous course"
                  className="p-1.5 rounded-lg bg-white/90 dark:bg-zinc-800 border border-slate-200/80 dark:border-zinc-700 text-slate-600 dark:text-zinc-300 hover:text-indigo-600 hover:border-indigo-300 transition-colors cursor-pointer shadow-2xs"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => stepBy(1)}
                  aria-label="Next course"
                  className="p-1.5 rounded-lg bg-white/90 dark:bg-zinc-800 border border-slate-200/80 dark:border-zinc-700 text-slate-600 dark:text-zinc-300 hover:text-indigo-600 hover:border-indigo-300 transition-colors cursor-pointer shadow-2xs"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </>
            )}

            {count > 0 && (
              <button
                type="button"
                onClick={() => {
                  setViewMode((m) => (m === 'dome' ? 'grid' : 'dome'));
                }}
                className="px-2.5 py-1.5 rounded-lg bg-white/90 dark:bg-zinc-800 border border-slate-200/80 dark:border-zinc-700 text-[11px] font-bold text-slate-700 dark:text-zinc-200 hover:border-indigo-300 hover:text-indigo-600 transition-colors flex items-center gap-1.5 cursor-pointer shadow-2xs"
              >
                {viewMode === 'dome' ? (
                  <>
                    <LayoutGrid className="w-3.5 h-3.5" />
                    <span>All Grid</span>
                  </>
                ) : (
                  <>
                    <Orbit className="w-3.5 h-3.5" />
                    <span>3D Dome</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">
          {viewMode === 'dome'
            ? 'Drag horizontally or click flanking cohorts on the curved 3D dome to explore programs and inspect their interactive syllabus.'
            : 'Browse every upcoming cohort inside the level-matched gallery and click any card to view its full roadmap.'}
        </p>
      </div>

      {/* Main Content Stage */}
      {count === 0 ? (
        <div className="relative z-10 flex-1 flex flex-col items-center justify-center p-10 text-center rounded-2xl bg-white/80 dark:bg-zinc-900/80 border border-slate-200/60 dark:border-zinc-800 my-4">
          <BookOpen className="w-8 h-8 text-slate-400 mx-auto mb-3" />
          <p className="text-sm font-semibold text-slate-600 dark:text-zinc-300">
            No upcoming cohorts currently open for enrollment. Check back soon.
          </p>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="relative z-10 flex-1 min-h-[380px] sm:min-h-[420px] max-h-[505px] overflow-y-auto pr-0.5 sm:pr-1 my-4">
          <div className="grid grid-cols-2 gap-2.5 sm:gap-4">
            {courses.map((course) => {
              const heroImg = course.imageUrl || FALLBACK_COURSE_IMG;
              return (
                <div
                  key={course.id}
                  onClick={() => onSelectCourse(course.id)}
                  className="group bg-white dark:bg-zinc-900 border border-slate-200/60 dark:border-zinc-800 hover:border-amber-200/80 dark:hover:border-amber-900/50 rounded-xl sm:rounded-2xl overflow-hidden shadow-sm hover:shadow-xl transition-all duration-300 cursor-pointer flex flex-col active:scale-[0.98]"
                >
                  <div className="relative h-24 sm:h-32 bg-slate-100 dark:bg-zinc-800 overflow-hidden shrink-0">
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-900/80 via-slate-900/20 to-transparent z-10" />
                    <img
                      src={heroImg}
                      alt={course.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700 ease-out"
                    />
                    <div className="absolute top-1.5 left-1.5 sm:top-2.5 sm:left-2.5 z-10 max-w-[70%]">
                      <span className="bg-white/95 dark:bg-zinc-900/95 text-slate-800 dark:text-zinc-200 text-[7.5px] sm:text-[9px] font-bold px-1.5 py-0.5 sm:px-2.5 sm:py-1 rounded-full shadow-sm flex items-center gap-1 sm:gap-1.5 uppercase tracking-wider backdrop-blur-xs truncate">
                        <span className="w-1 h-1 sm:w-1.5 sm:h-1.5 rounded-full bg-red-500 animate-pulse shrink-0" />
                        <span className="truncate">BATCH {course.batchNumber || 'STB_001'}</span>
                      </span>
                    </div>
                    <div className="absolute top-1.5 right-1.5 sm:top-2 sm:right-2 shrink-0 bg-white/90 dark:bg-zinc-900/90 rounded-xl border border-slate-100 dark:border-zinc-800 shadow-sm backdrop-blur-xs z-10 scale-[0.5] sm:scale-[0.65] origin-top-right">
                      {renderCategoryIcon(course.name)}
                    </div>
                  </div>
                  <div className="p-2.5 sm:p-3.5 flex-1 flex flex-col justify-between text-left">
                    <div>
                      <h4 className="font-extrabold text-xs sm:text-sm text-slate-900 dark:text-white leading-snug tracking-tight group-hover:text-amber-500 transition-colors line-clamp-1">
                        {course.name}
                      </h4>
                      <p className="text-[10px] sm:text-[11px] text-slate-500 dark:text-zinc-400 mt-1 line-clamp-2 leading-relaxed">
                        {course.description ||
                          'Deep dive career pathway designed with comprehensive roadmap and 1-on-1 cohort sessions.'}
                      </p>
                      <div className="mt-2 sm:mt-2.5 flex items-center justify-between gap-1 border-t border-slate-100 dark:border-zinc-800/80 pt-2">
                        <div className="flex flex-col min-w-0">
                          <span className="text-[7.5px] sm:text-[8.5px] text-slate-400 font-bold uppercase tracking-wider truncate">
                            {course.paymentMode === 'monthly' ? 'Monthly' : 'One-Shot'}
                            <span className="hidden sm:inline">
                              {course.paymentMode === 'monthly' ? ' Payout' : ' Fee'}
                            </span>
                          </span>
                          <span className="text-xs sm:text-sm font-black text-slate-900 dark:text-white tracking-tight mt-0.5 whitespace-nowrap">
                            <span className="mr-0.5 sm:mr-1 inline-block font-sans font-black">₹</span>
                            {(course.fee || 14999).toLocaleString('en-IN')}
                            {course.paymentMode === 'monthly' && (
                              <span className="text-[9px] sm:text-[10px] font-bold text-emerald-600 ml-0.5">/mo</span>
                            )}
                          </span>
                        </div>
                        <div className="bg-slate-100 dark:bg-zinc-800 px-1.5 py-0.5 sm:px-2 sm:py-0.5 rounded-md sm:rounded-lg border border-slate-200 dark:border-zinc-700 text-center shrink-0">
                          <span className="text-[7px] sm:text-[8px] uppercase font-bold text-slate-600 dark:text-zinc-400 tracking-wider block">
                            Duration
                          </span>
                          <span className="text-[9.5px] sm:text-[10.5px] font-black text-slate-800 dark:text-zinc-200 block whitespace-nowrap">
                            {course.durationUnit === 'weeks' ||
                            (!course.durationUnit && course.durationWeeks && !course.durationMonths)
                              ? `${course.durationMonths || course.durationWeeks || 12} Weeks`
                              : `${course.durationMonths || 6} Months`}
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="border-t border-slate-100 dark:border-zinc-800/80 pt-2 mt-2 sm:mt-2.5 flex items-center justify-between text-[9.5px] sm:text-[10.5px] text-slate-500 font-medium gap-1">
                      <span className="hidden sm:inline text-[9px] font-bold text-slate-400 font-mono truncate">
                        ID: {course.code || course.batchNumber || 'COHORT'}
                      </span>
                      <span className="font-bold flex items-center justify-end sm:justify-start w-full sm:w-auto gap-0.5 sm:gap-1 text-slate-500 group-hover:text-slate-800 dark:group-hover:text-zinc-200 whitespace-nowrap">
                        <span className="sm:hidden">Syllabus</span>
                        <span className="hidden sm:inline">Interactive Syllabus</span>
                        <ChevronRight className="w-3 h-3" />
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* 3D Dome Stage */
        <div
          ref={stageRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className={`relative z-10 flex-1 min-h-[430px] sm:min-h-[460px] flex items-center justify-center my-3 select-none touch-pan-y ${
            isDragging ? 'cursor-grabbing' : count > 1 ? 'cursor-grab' : ''
          }`}
          style={{ perspective: '1250px' }}
        >
          {/* Subtle SVG Dome Meridian & Arc Ring */}
          <svg
            aria-hidden="true"
            viewBox="0 0 600 380"
            className="pointer-events-none absolute inset-0 w-full h-full opacity-45 dark:opacity-25"
          >
            <ellipse
              cx="300"
              cy="205"
              rx="265"
              ry="135"
              fill="none"
              stroke="currentColor"
              strokeDasharray="4 6"
              className="text-indigo-300 dark:text-indigo-500/40"
              strokeWidth="1"
            />
            <ellipse
              cx="300"
              cy="235"
              rx="235"
              ry="90"
              fill="none"
              stroke="currentColor"
              className="text-slate-300/70 dark:text-zinc-700"
              strokeWidth="1"
            />
            <path
              d="M 55 225 Q 300 45 545 225"
              fill="none"
              stroke="currentColor"
              className="text-indigo-200/70 dark:text-indigo-500/25"
              strokeWidth="1"
            />
          </svg>

          <div
            className="relative w-full h-[385px] flex items-center justify-center"
            style={{ transformStyle: 'preserve-3d' }}
          >
            {courses.map((course, idx) => {
              const delta = getWrappedDelta(idx, renderOffset);
              const absDelta = Math.abs(delta);
              if (absDelta > 2.35) return null;

              const angleDeg = delta * stepAngleDeg;
              const angleRad = (angleDeg * Math.PI) / 180;
              const translateX = Math.sin(angleRad) * radiusX;
              const translateZ = (Math.cos(angleRad) - 1) * 190;
              const translateY = (1 - Math.cos(angleRad)) * 28;
              const rotateY = -angleDeg * 0.56;
              const rotateX = -absDelta * 2.2;
              const scale = Math.max(0.74, 1 - absDelta * 0.13);
              const opacity =
                absDelta <= 1.25
                  ? 1 - absDelta * 0.14
                  : Math.max(0, 1 - (absDelta - 1.25) * 0.85);
              const zIndex = Math.round(100 - absDelta * 20);
              const isFront = idx === activeIndex || absDelta < 0.45;
              const heroImg = course.imageUrl || FALLBACK_COURSE_IMG;

              return (
                <div
                  key={course.id}
                  onClick={() => {
                    if (didDragRef.current) return;
                    if (isFront) {
                      onSelectCourse(course.id);
                    } else {
                      jumpToCourse(idx);
                    }
                  }}
                  style={{
                    transform: `translate3d(${translateX.toFixed(1)}px, ${translateY.toFixed(
                      1
                    )}px, ${translateZ.toFixed(1)}px) rotateY(${rotateY.toFixed(
                      2
                    )}deg) rotateX(${rotateX.toFixed(2)}deg) scale(${scale.toFixed(3)})`,
                    opacity: Number(opacity.toFixed(3)),
                    zIndex,
                    willChange: 'transform, opacity',
                  }}
                  className={`absolute w-[258px] sm:w-[278px] bg-white dark:bg-zinc-900 rounded-2xl overflow-hidden flex flex-col transition-all duration-300 cursor-pointer ${
                    isFront
                      ? 'border border-indigo-200/90 dark:border-indigo-500/40 shadow-[0_22px_45px_-15px_rgba(79,70,229,0.22)] ring-1 ring-indigo-500/10 hover:border-indigo-400 hover:shadow-[0_26px_52px_-12px_rgba(79,70,229,0.28)]'
                      : 'border border-slate-200/80 dark:border-zinc-800 shadow-lg hover:border-indigo-200'
                  }`}
                >
                  {/* Card Header Image */}
                  <div className="relative h-36 bg-slate-100 dark:bg-zinc-800 overflow-hidden shrink-0">
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-900/80 via-slate-900/20 to-transparent z-10" />
                    <img
                      src={heroImg}
                      alt={course.name}
                      draggable={false}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute top-3 left-3 z-10">
                      <span className="bg-white/95 dark:bg-zinc-900/95 text-slate-800 dark:text-zinc-200 text-[9px] font-bold px-2.5 py-1 rounded-full shadow-sm flex items-center gap-1.5 uppercase tracking-wider backdrop-blur-xs">
                        <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
                        BATCH {course.batchNumber || 'STB_001'}
                      </span>
                    </div>
                    <div className="absolute top-2.5 right-2.5 shrink-0 bg-white/90 dark:bg-zinc-900/90 rounded-xl border border-slate-100 dark:border-zinc-800 shadow-sm backdrop-blur-xs z-10 scale-[0.68] origin-top-right">
                      {renderCategoryIcon(course.name)}
                    </div>
                  </div>

                  {/* Card Body */}
                  <div className="p-4 flex-1 flex flex-col justify-between bg-white dark:bg-zinc-900">
                    <div>
                      <h4 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white leading-snug tracking-tight line-clamp-1">
                        {course.name}
                      </h4>
                      <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1 line-clamp-2 leading-relaxed">
                        {course.description ||
                          'Deep dive career pathway designed with comprehensive roadmap and 1-on-1 cohort sessions.'}
                      </p>

                      <div className="mt-3 flex items-center justify-between border-t border-slate-100 dark:border-zinc-800/80 pt-2.5">
                        <div className="flex flex-col">
                          <span className="text-[8.5px] text-slate-400 dark:text-zinc-500 font-bold uppercase tracking-wider">
                            {course.paymentMode === 'monthly' ? 'Monthly Payout' : 'One-Shot Fee'}
                          </span>
                          <span className="text-sm font-black text-slate-900 dark:text-white tracking-tight mt-0.5">
                            <span className="mr-1 inline-block font-sans font-black">₹</span>
                            {(course.fee || 14999).toLocaleString('en-IN')}
                            {course.paymentMode === 'monthly' && (
                              <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 ml-0.5">
                                /mo
                              </span>
                            )}
                          </span>
                        </div>
                        <div className="bg-slate-100 dark:bg-zinc-800 px-2 py-0.5 rounded-lg border border-slate-200 dark:border-zinc-700 text-center">
                          <span className="text-[8.5px] uppercase font-bold text-slate-600 dark:text-zinc-400 tracking-wider block">
                            Duration
                          </span>
                          <span className="text-[11px] font-black text-slate-800 dark:text-zinc-200 mt-0.5 block">
                            {course.durationUnit === 'weeks' ||
                            (!course.durationUnit && course.durationWeeks && !course.durationMonths)
                              ? `${course.durationMonths || course.durationWeeks || 12} Weeks`
                              : `${course.durationMonths || 6} Months`}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="border-t border-slate-100 dark:border-zinc-800/80 pt-2.5 mt-3 flex items-center justify-between text-[11px] text-slate-500 dark:text-zinc-400 font-medium">
                      <span className="flex items-center gap-1 text-[9px] font-bold text-slate-400 dark:text-zinc-500 font-mono">
                        ID: {course.code || course.batchNumber || 'COHORT'}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectCourse(course.id);
                        }}
                        className="text-[10.5px] font-bold transition-colors flex items-center gap-1 text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 cursor-pointer"
                      >
                        Interactive Syllabus <ChevronRight className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Bottom Bar — keeps bottom CTA level aligned with right-hand Admission button */}
      {count > 0 && (
        <div className="relative z-10 pt-2 flex flex-col gap-3">
          {viewMode === 'dome' && count > 1 && (
            <div className="flex items-center justify-center gap-1.5 flex-wrap">
              {courses.map((c, idx) => {
                const isSelected = idx === activeIndex;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => jumpToCourse(idx)}
                    aria-label={`Focus ${c.name}`}
                    className={`h-2 rounded-full transition-all duration-300 cursor-pointer ${
                      isSelected
                        ? 'w-7 bg-indigo-600 dark:bg-indigo-400'
                        : 'w-2 bg-slate-300 dark:bg-zinc-700 hover:bg-indigo-300'
                    }`}
                  />
                );
              })}
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              if (onSeeAllCourses) {
                onSeeAllCourses();
              } else if (activeCourse) {
                onSelectCourse(activeCourse.id);
              }
            }}
            className="w-full py-3.5 bg-white hover:bg-indigo-50/70 dark:bg-zinc-900 dark:hover:bg-zinc-800 text-[#1D1D1F] dark:text-white border border-slate-200/80 dark:border-zinc-700 hover:border-indigo-300 rounded-xl font-bold flex items-center justify-center gap-2 transition-all shadow-xs active:scale-[0.98] text-xs cursor-pointer"
          >
            <span>See All Courses</span>
            <ArrowRight className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          </button>
        </div>
      )}
    </div>
  );
};
