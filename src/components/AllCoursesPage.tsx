import React, { useState, useMemo } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  ChevronRight,
  Search,
  Atom,
  Code2,
  Target,
} from 'lucide-react';
import { Course } from '../types';

interface AllCoursesPageProps {
  courses: Course[];
  onBack: () => void;
  onSelectCourse: (courseId: string) => void;
  onEnroll?: (course: Course) => void;
  isDark?: boolean;
}

const FALLBACK_COURSE_IMG =
  'https://images.unsplash.com/photo-1517694712202-14dd9538aa97?q=80&w=800&auto=format&fit=crop';

const getCourseCategory = (courseName: string): string => {
  const nameLower = courseName.toLowerCase();
  if (
    nameLower.includes('product') ||
    nameLower.includes('management') ||
    nameLower.includes('business') ||
    nameLower.includes('mba') ||
    nameLower.includes('pm')
  ) {
    return 'Product Management with AI';
  }
  if (
    nameLower.includes('data science') ||
    nameLower.includes('machine learning') ||
    nameLower.includes('ml') ||
    nameLower.includes('biology') ||
    nameLower.includes('neet') ||
    nameLower.includes('medical') ||
    nameLower.includes('chemistry') ||
    nameLower.includes('science')
  ) {
    return 'Data Science and AI-ML';
  }
  if (
    nameLower.includes('analytics') ||
    nameLower.includes('analysis') ||
    nameLower.includes('statistics') ||
    nameLower.includes('stats')
  ) {
    return 'Analytics and AI';
  }
  if (
    nameLower.includes('software') ||
    nameLower.includes('engineering') ||
    nameLower.includes('web') ||
    nameLower.includes('frontend') ||
    nameLower.includes('backend') ||
    nameLower.includes('cse') ||
    nameLower.includes('coding') ||
    nameLower.includes('jee') ||
    nameLower.includes('physics') ||
    nameLower.includes('math')
  ) {
    return 'Software Development Engineering';
  }
  if (
    nameLower.includes('marketing') ||
    nameLower.includes('seo') ||
    nameLower.includes('sales')
  ) {
    return 'Marketing and Analytics';
  }
  if (
    nameLower.includes('finance') ||
    nameLower.includes('fintech') ||
    nameLower.includes('accounting') ||
    nameLower.includes('blockchain') ||
    nameLower.includes('money') ||
    nameLower.includes('technology')
  ) {
    return 'Finance and Technology';
  }
  return 'Software Development Engineering';
};

const renderCategoryBadge = (courseName: string) => {
  const category = getCourseCategory(courseName);
  switch (category) {
    case 'Product Management with AI':
      return (
        <div className="relative w-10 h-10 flex items-center justify-center shrink-0 select-none bg-indigo-50 dark:bg-indigo-950/40 rounded-xl border border-indigo-100/50 dark:border-indigo-900/30">
          <div className="grid grid-cols-2 gap-0.5 w-6 h-6">
            <div className="bg-[#8E8EF0] rounded-xs shadow-xs" />
            <div className="bg-amber-400 rounded-xs shadow-xs flex items-center justify-center">
              <span className="text-white font-black text-[9px] leading-none">+</span>
            </div>
            <div className="bg-[#5D7BEE] rounded-xs shadow-xs" />
            <div className="bg-[#C96CEB] rounded-xs shadow-xs" />
          </div>
        </div>
      );
    case 'Analytics and AI':
      return (
        <div className="relative w-10 h-10 flex items-center justify-center shrink-0 select-none bg-blue-50 dark:bg-blue-950/40 rounded-xl border border-blue-100/50 dark:border-blue-900/30">
          <div className="flex items-end gap-0.5 h-5">
            <div className="w-1 h-2 bg-[#3B82F6] rounded-xs shadow-xs" />
            <div className="w-1 h-3.5 bg-[#A855F7] rounded-xs shadow-xs" />
            <div className="w-1 h-5 bg-[#EF4444] rounded-xs shadow-xs" />
          </div>
        </div>
      );
    case 'Data Science and AI-ML':
      return (
        <div className="relative w-10 h-10 flex items-center justify-center shrink-0 select-none bg-purple-50 dark:bg-purple-950/40 rounded-xl border border-purple-100/50 dark:border-purple-900/30">
          <Atom className="w-5 h-5 text-[#A855F7]" />
        </div>
      );
    case 'Marketing and Analytics':
      return (
        <div className="relative w-10 h-10 flex items-center justify-center shrink-0 select-none bg-rose-50 dark:bg-rose-950/40 rounded-xl border border-rose-100/50 dark:border-rose-900/30">
          <Target className="w-5 h-5 text-rose-500" />
        </div>
      );
    case 'Finance and Technology':
      return (
        <div className="relative w-10 h-10 flex items-center justify-center shrink-0 select-none bg-[#2563EB]/10 rounded-xl border border-blue-500/20">
          <span className="text-[#2563EB] dark:text-blue-400 font-extrabold text-sm font-sans">
            $
          </span>
        </div>
      );
    default:
      return (
        <div className="relative w-10 h-10 flex items-center justify-center shrink-0 select-none bg-red-50 dark:bg-red-950/40 rounded-xl border border-red-100/50 dark:border-red-900/30">
          <Code2 className="w-5 h-5 text-red-500" />
        </div>
      );
  }
};

export const AllCoursesPage: React.FC<AllCoursesPageProps> = ({
  courses,
  onBack,
  onSelectCourse,
  onEnroll,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'upcoming' | 'ongoing'>('all');

  const visibleCourses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return courses
      .filter((c) => {
        if (statusFilter === 'upcoming' && c.status !== 'upcoming') return false;
        if (statusFilter === 'ongoing' && c.status !== 'ongoing') return false;
        if (statusFilter === 'all' && c.status === 'completed') return false;
        if (!q) return true;
        return (
          c.name.toLowerCase().includes(q) ||
          (c.description || '').toLowerCase().includes(q) ||
          (c.batchNumber || '').toLowerCase().includes(q) ||
          (c.code || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (a.status === 'upcoming' && b.status !== 'upcoming') return -1;
        if (a.status !== 'upcoming' && b.status === 'upcoming') return 1;
        return 0;
      });
  }, [courses, searchQuery, statusFilter]);

  return (
    <div className="min-h-screen bg-[#F5F5F7] dark:bg-zinc-950 text-[#1D1D1F] dark:text-zinc-100 font-sans pb-20">
      {/* Top Sticky Header */}
      <header className="sticky top-0 z-50 bg-white/85 dark:bg-zinc-950/85 backdrop-blur-md border-b border-black/5 dark:border-zinc-800 px-6 py-3.5">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBack}
            className="flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Home</span>
          </button>

          <div className="flex items-center gap-2">
            <span className="px-2.5 py-1 bg-transparent text-red-600 dark:text-red-400 rounded-md text-[10px] font-bold uppercase tracking-wider border border-red-500/35">
              {visibleCourses.length} {visibleCourses.length === 1 ? 'Course' : 'Courses'}
            </span>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-3 sm:px-6 pt-6 sm:pt-12">
        {/* Page Heading + Search/Filters */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 sm:gap-6 mb-6 sm:mb-10">
          <div className="max-w-2xl text-left">
            <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-[#1D1D1F] dark:text-white leading-tight">
              All Cohort Courses
            </h1>
            <p className="text-sm text-slate-600 dark:text-zinc-400 mt-2 leading-relaxed">
              Explore every available cohort program in one view. Select any course to inspect its month-by-month syllabus roadmap, batch schedule, and enrollment options.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search courses or batch ID..."
                className="w-full sm:w-64 pl-9 pr-4 py-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800 text-xs font-medium text-slate-800 dark:text-zinc-200 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-400"
              />
            </div>

            <div className="flex items-center bg-white dark:bg-zinc-900 p-1 rounded-xl border border-slate-200/80 dark:border-zinc-800">
              {(['all', 'upcoming', 'ongoing'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setStatusFilter(tab)}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold capitalize transition-colors cursor-pointer ${
                    statusFilter === tab
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {tab === 'all' ? 'All' : tab}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Courses Grid */}
        {visibleCourses.length === 0 ? (
          <div className="bg-white dark:bg-zinc-900 border border-slate-200/70 dark:border-zinc-800 rounded-3xl p-16 text-center shadow-xs">
            <BookOpen className="w-10 h-10 text-slate-400 mx-auto mb-3" />
            <h2 className="text-base font-bold text-slate-800 dark:text-zinc-200">
              No matching courses found
            </h2>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
              Try clearing your search filter or switching cohort status.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-6">
            {visibleCourses.map((course) => {
              const heroImg = course.imageUrl || FALLBACK_COURSE_IMG;
              return (
                <div
                  key={course.id}
                  onClick={() => onSelectCourse(course.id)}
                  className="group bg-white dark:bg-zinc-900 border border-slate-200/60 dark:border-zinc-800 hover:border-indigo-300 dark:hover:border-indigo-500/50 rounded-xl sm:rounded-2xl overflow-hidden shadow-sm hover:shadow-xl transition-all duration-300 cursor-pointer flex flex-col active:scale-[0.99]"
                >
                  {/* Card Header Image */}
                  <div className="relative h-24 sm:h-40 bg-slate-100 dark:bg-zinc-800 overflow-hidden shrink-0">
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-900/80 via-slate-900/20 to-transparent z-10" />
                    <img
                      src={heroImg}
                      alt={course.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700 ease-out"
                    />
                    <div className="absolute top-1.5 left-1.5 sm:top-3 sm:left-3 z-10 flex items-center gap-1.5 max-w-[70%]">
                      <span className="bg-white/95 dark:bg-zinc-900/95 text-slate-800 dark:text-zinc-200 text-[7.5px] sm:text-[9px] font-bold px-1.5 py-0.5 sm:px-2.5 sm:py-1 rounded-full shadow-sm flex items-center gap-1 sm:gap-1.5 uppercase tracking-wider backdrop-blur-xs truncate">
                        <span
                          className={`w-1 h-1 sm:w-1.5 sm:h-1.5 rounded-full shrink-0 ${
                            course.status === 'ongoing' ? 'bg-emerald-500' : 'bg-red-500 animate-pulse'
                          }`}
                        />
                        <span className="truncate">BATCH {course.batchNumber || 'STB_001'}</span>
                      </span>
                    </div>

                    <div className="absolute top-1.5 right-1.5 sm:top-2.5 sm:right-2.5 shrink-0 bg-white/90 dark:bg-zinc-900/90 rounded-xl border border-slate-100 dark:border-zinc-800 shadow-sm backdrop-blur-xs z-10 scale-[0.52] sm:scale-[0.7] origin-top-right">
                      {renderCategoryBadge(course.name)}
                    </div>
                  </div>

                  {/* Card Details */}
                  <div className="p-2.5 sm:p-5 flex-1 flex flex-col justify-between text-left">
                    <div>
                      <h2 className="font-extrabold text-xs sm:text-base text-slate-900 dark:text-white leading-snug tracking-tight group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors line-clamp-1">
                        {course.name}
                      </h2>

                      <p className="text-[10px] sm:text-xs text-slate-500 dark:text-zinc-400 mt-1 sm:mt-1.5 line-clamp-2 leading-relaxed whitespace-pre-wrap break-words">
                        {course.description ||
                          'Deep dive career pathway designed with comprehensive roadmap and 1-on-1 cohort sessions.'}
                      </p>

                      <div className="mt-2 sm:mt-4 flex items-center justify-between gap-1 border-t border-slate-100 dark:border-zinc-800/80 pt-2 sm:pt-3">
                        <div className="flex flex-col min-w-0">
                          <span className="text-[7.5px] sm:text-[9px] text-slate-400 dark:text-zinc-500 font-bold uppercase tracking-wider truncate">
                            {course.paymentMode === 'monthly' ? 'Monthly' : 'One-Shot'}
                            <span className="hidden sm:inline">
                              {course.paymentMode === 'monthly' ? ' Payout' : ' Fee'}
                            </span>
                          </span>
                          <span className="text-xs sm:text-base font-black text-slate-900 dark:text-white tracking-tight mt-0.5 whitespace-nowrap">
                            <span className="mr-0.5 sm:mr-1 inline-block font-sans font-black">₹</span>
                            {(course.fee || 14999).toLocaleString('en-IN')}
                            {course.paymentMode === 'monthly' && (
                              <span className="text-[9px] sm:text-[11px] font-bold text-emerald-600 dark:text-emerald-400 ml-0.5">
                                /mo
                              </span>
                            )}
                          </span>
                          <span className="text-[8.5px] sm:text-[10px] text-slate-500 dark:text-zinc-400 font-medium mt-0.5 whitespace-nowrap tabular-nums">
                            {course.admissionFeeEnabled && Number(course.admissionFee) > 0
                              ? `Admission: ₹${Math.round(Number(course.admissionFee)).toLocaleString('en-IN')}`
                              : 'Free admission'}
                          </span>
                        </div>
                        <div className="bg-slate-100 dark:bg-zinc-800 px-1.5 py-0.5 sm:px-2.5 sm:py-1 rounded-md sm:rounded-lg border border-slate-200 dark:border-zinc-700 text-center shrink-0">
                          <span className="text-[7px] sm:text-[8.5px] uppercase font-bold text-slate-600 dark:text-zinc-400 tracking-wider block">
                            Duration
                          </span>
                          <span className="text-[9.5px] sm:text-[11px] font-black text-slate-800 dark:text-zinc-200 mt-0.5 block whitespace-nowrap">
                            {course.durationUnit === 'weeks' ||
                            (!course.durationUnit && course.durationWeeks && !course.durationMonths)
                              ? `${course.durationMonths || course.durationWeeks || 12} Weeks`
                              : `${course.durationMonths || 6} Months`}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="border-t border-slate-100 dark:border-zinc-800/80 pt-2 sm:pt-3 mt-2.5 sm:mt-4 flex items-center justify-between text-[10px] sm:text-[11px] text-slate-500 dark:text-zinc-400 font-medium gap-1 sm:gap-2">
                      <span className="hidden sm:inline text-[9.5px] font-bold text-slate-400 dark:text-zinc-500 font-mono truncate">
                        ID: {course.code || course.batchNumber || 'COHORT'}
                      </span>
                      <div className="flex items-center justify-between sm:justify-end w-full sm:w-auto gap-1.5 sm:gap-3">
                        {onEnroll && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onEnroll(course);
                            }}
                            className="text-[9.5px] sm:text-[11px] font-bold text-slate-600 dark:text-zinc-300 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors flex items-center gap-0.5 sm:gap-1 cursor-pointer whitespace-nowrap"
                          >
                            Apply <ArrowRight className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
                          </button>
                        )}
                        <span className="text-[9.5px] sm:text-[11px] font-bold transition-colors flex items-center gap-0.5 sm:gap-1 text-indigo-600 dark:text-indigo-400 whitespace-nowrap">
                          <span className="sm:hidden">Syllabus</span>
                          <span className="hidden sm:inline">Interactive Syllabus</span>
                          <ChevronRight className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
};
