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

  const formatDuration = (course: Course) =>
    course.durationUnit === 'weeks' ||
    (!course.durationUnit && course.durationWeeks && !course.durationMonths)
      ? `${course.durationMonths || course.durationWeeks || 12} Weeks`
      : `${course.durationMonths || 6} Months`;

  const formatAdmission = (course: Course) =>
    course.admissionFeeEnabled && Number(course.admissionFee) > 0
      ? `Admission: ₹${Math.round(Number(course.admissionFee)).toLocaleString('en-IN')}`
      : 'Free admission';

  return (
    <div
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className="relative flex flex-col justify-between h-full"
    >
      {/* Header Row */}
      <div className="pb-4 border-b border-slate-200/90 dark:border-white/10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-baseline gap-2.5 flex-wrap">
            <h3 className="font-serif text-2xl font-bold text-slate-950 dark:text-white tracking-tight">
              Upcoming batches
            </h3>
            <span className="text-xs text-slate-500 dark:text-zinc-400 tabular-nums">
              {count} {count === 1 ? 'batch' : 'batches'}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {viewMode === 'dome' && count > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => setIsAutoOrbit((v) => !v)}
                  title={isAutoOrbit ? 'Pause rotation' : 'Resume rotation'}
                  aria-label={isAutoOrbit ? 'Pause rotation' : 'Resume rotation'}
                  className="p-2 rounded-md border border-slate-200 dark:border-white/15 text-slate-600 dark:text-zinc-300 hover:text-slate-950 dark:hover:text-white hover:border-slate-400 dark:hover:border-white/30 transition-colors cursor-pointer"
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
                  className="p-2 rounded-md border border-slate-200 dark:border-white/15 text-slate-600 dark:text-zinc-300 hover:text-slate-950 dark:hover:text-white hover:border-slate-400 dark:hover:border-white/30 transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => stepBy(1)}
                  aria-label="Next course"
                  className="p-2 rounded-md border border-slate-200 dark:border-white/15 text-slate-600 dark:text-zinc-300 hover:text-slate-950 dark:hover:text-white hover:border-slate-400 dark:hover:border-white/30 transition-colors cursor-pointer"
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
                className="px-3 py-1.5 rounded-md border border-slate-200 dark:border-white/15 text-xs font-medium text-slate-700 dark:text-zinc-200 hover:border-slate-400 dark:hover:border-white/30 hover:text-slate-950 dark:hover:text-white transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                {viewMode === 'dome' ? (
                  <>
                    <LayoutGrid className="w-3.5 h-3.5" />
                    <span>Grid view</span>
                  </>
                ) : (
                  <>
                    <Orbit className="w-3.5 h-3.5" />
                    <span>3D view</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        <p className="text-[13.5px] text-slate-600 dark:text-zinc-400 leading-relaxed mt-1.5">
          {viewMode === 'dome'
            ? 'Drag left or right, or select any batch to read its syllabus and fee details.'
            : 'Click any batch to view its syllabus, fees, admission exam, and start date.'}
        </p>
      </div>

      {/* Main Content Stage */}
      {count === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center p-10 text-center rounded-lg border border-slate-200 dark:border-white/10 bg-[#FAF9F6] dark:bg-[#131316] my-5">
          <BookOpen className="w-7 h-7 text-slate-400 mx-auto mb-3" />
          <p className="text-sm font-medium text-slate-600 dark:text-zinc-300">
            No upcoming batches are open right now. Check back soon.
          </p>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="flex-1 min-h-[380px] sm:min-h-[420px] max-h-[520px] overflow-y-auto pr-1 my-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            {courses.map((course) => {
              const heroImg = course.imageUrl || FALLBACK_COURSE_IMG;
              const isMonthly = course.paymentMode === 'monthly';
              const batchText = course.batchNumber || course.code || 'Open batch';
              return (
                <article
                  key={course.id}
                  onClick={() => onSelectCourse(course.id)}
                  className="group bg-white dark:bg-[#131316] border border-slate-200/90 dark:border-white/10 hover:border-slate-400 dark:hover:border-white/25 rounded-lg overflow-hidden transition-colors duration-200 cursor-pointer flex flex-col"
                >
                  <div className="relative aspect-[16/9] bg-[#EAE8E1] dark:bg-zinc-800 overflow-hidden shrink-0">
                    <img
                      src={heroImg}
                      alt={course.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500 ease-out"
                    />
                  </div>

                  <div className="p-4 flex-1 flex flex-col justify-between text-left">
                    <div>
                      <p className="text-[11px] font-mono text-slate-500 dark:text-zinc-400 truncate">
                        {batchText} · {formatDuration(course)}
                      </p>
                      <h4 className="font-serif text-[17px] font-bold text-slate-950 dark:text-white leading-snug mt-1 line-clamp-1 group-hover:text-[#5D1E21] dark:group-hover:text-rose-200 transition-colors">
                        {course.name}
                      </h4>
                      <p className="text-[12.5px] text-slate-600 dark:text-zinc-400 mt-1.5 line-clamp-2 leading-relaxed">
                        {course.description ||
                          'Structured batch with live classes, assignments, and mentor guidance.'}
                      </p>
                    </div>

                    <div className="border-t border-slate-200/80 dark:border-white/10 pt-3 mt-4 flex items-end justify-between gap-2">
                      <div className="min-w-0 tabular-nums">
                        <p className="text-[15px] font-bold text-slate-950 dark:text-white leading-none whitespace-nowrap">
                          ₹{(course.fee || 14999).toLocaleString('en-IN')}
                          {isMonthly && (
                            <span className="text-xs font-normal text-slate-500 dark:text-zinc-400 ml-0.5">
                              /mo
                            </span>
                          )}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1 whitespace-nowrap">
                          {formatAdmission(course)}
                        </p>
                      </div>

                      <span className="text-xs font-medium text-[#5D1E21] dark:text-rose-300 inline-flex items-center gap-1 whitespace-nowrap shrink-0 group-hover:translate-x-0.5 transition-transform">
                        <span>Syllabus</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </div>
                </article>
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
          className={`relative flex-1 min-h-[430px] sm:min-h-[460px] flex items-center justify-center my-3 select-none touch-pan-y ${
            isDragging ? 'cursor-grabbing' : count > 1 ? 'cursor-grab' : ''
          }`}
          style={{ perspective: '1250px' }}
        >
          {/* Subtle architectural ellipse guides */}
          <svg
            aria-hidden="true"
            viewBox="0 0 600 380"
            className="pointer-events-none absolute inset-0 w-full h-full opacity-40 dark:opacity-20"
          >
            <ellipse
              cx="300"
              cy="205"
              rx="265"
              ry="135"
              fill="none"
              stroke="currentColor"
              strokeDasharray="4 6"
              className="text-slate-300 dark:text-zinc-700"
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
              const isMonthly = course.paymentMode === 'monthly';
              const batchText = course.batchNumber || course.code || 'Open batch';

              return (
                <article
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
                  className={`absolute w-[258px] sm:w-[278px] bg-white dark:bg-[#131316] rounded-lg overflow-hidden flex flex-col transition-all duration-300 cursor-pointer border ${
                    isFront
                      ? 'border-slate-900/25 dark:border-white/30 shadow-[0_20px_40px_-20px_rgba(15,23,42,0.28)]'
                      : 'border-slate-200 dark:border-white/10 shadow-md hover:border-slate-400'
                  }`}
                >
                  <div className="relative h-36 bg-[#EAE8E1] dark:bg-zinc-800 overflow-hidden shrink-0">
                    <img
                      src={heroImg}
                      alt={course.name}
                      draggable={false}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>

                  <div className="p-4 flex-1 flex flex-col justify-between text-left bg-white dark:bg-[#131316]">
                    <div>
                      <p className="text-[11px] font-mono text-slate-500 dark:text-zinc-400 truncate">
                        {batchText} · {formatDuration(course)}
                      </p>
                      <h4 className="font-serif text-[17px] font-bold text-slate-950 dark:text-white leading-snug mt-1 line-clamp-1">
                        {course.name}
                      </h4>
                      <p className="text-[12px] text-slate-600 dark:text-zinc-400 mt-1 line-clamp-2 leading-relaxed">
                        {course.description ||
                          'Structured batch with live classes, assignments, and mentor guidance.'}
                      </p>
                    </div>

                    <div className="border-t border-slate-200/80 dark:border-white/10 pt-3 mt-3.5 flex items-end justify-between gap-2">
                      <div className="tabular-nums">
                        <p className="text-[15px] font-bold text-slate-950 dark:text-white leading-none whitespace-nowrap">
                          ₹{(course.fee || 14999).toLocaleString('en-IN')}
                          {isMonthly && (
                            <span className="text-xs font-normal text-slate-500 dark:text-zinc-400 ml-0.5">
                              /mo
                            </span>
                          )}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1 whitespace-nowrap">
                          {formatAdmission(course)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectCourse(course.id);
                        }}
                        className="text-xs font-medium text-[#5D1E21] dark:text-rose-300 hover:underline inline-flex items-center gap-0.5 cursor-pointer whitespace-nowrap"
                      >
                        <span>Syllabus</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* Bottom Bar */}
      {count > 0 && (
        <div className="pt-4 border-t border-slate-200/90 dark:border-white/10 flex flex-col gap-3">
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
                    className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                      isSelected
                        ? 'w-6 bg-[#5D1E21] dark:bg-rose-300'
                        : 'w-1.5 bg-slate-300 dark:bg-zinc-700 hover:bg-slate-400'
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
            className="w-full py-3.5 px-5 bg-white dark:bg-transparent hover:bg-[#F7F6F2] dark:hover:bg-white/[0.04] text-slate-900 dark:text-white border border-slate-300 dark:border-white/20 rounded-md font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
          >
            <span>See all courses</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
};
