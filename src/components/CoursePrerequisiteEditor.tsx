import React, { useState } from 'react';
import { CourseLevel } from '../types';
import { QUALIFICATION_OPTIONS } from '../utils/prerequisiteUtils';

interface CoursePrerequisiteEditorProps {
  level: CourseLevel;
  onLevelChange: (level: CourseLevel) => void;
  prerequisiteCourses: string[];
  onPrerequisiteCoursesChange: (courses: string[]) => void;
  prerequisiteQualification: string;
  onPrerequisiteQualificationChange: (qualification: string) => void;
  prerequisiteNotes: string;
  onPrerequisiteNotesChange: (notes: string) => void;
  availableCourseNames: string[];
}

export const CoursePrerequisiteEditor: React.FC<CoursePrerequisiteEditorProps> = ({
  level,
  onLevelChange,
  prerequisiteCourses,
  onPrerequisiteCoursesChange,
  prerequisiteQualification,
  onPrerequisiteQualificationChange,
  prerequisiteNotes,
  onPrerequisiteNotesChange,
  availableCourseNames,
}) => {
  const [customCourseInput, setCustomCourseInput] = useState('');

  const allCourseChoices = Array.from(
    new Set([...availableCourseNames, ...prerequisiteCourses].map((c) => c.trim()).filter(Boolean))
  );

  const togglePrereqCourse = (name: string) => {
    const exists = prerequisiteCourses.some((c) => c.toLowerCase() === name.toLowerCase());
    if (exists) {
      onPrerequisiteCoursesChange(
        prerequisiteCourses.filter((c) => c.toLowerCase() !== name.toLowerCase())
      );
    } else {
      onPrerequisiteCoursesChange([...prerequisiteCourses, name]);
    }
  };

  const handleAddCustomCourse = () => {
    const trimmed = customCourseInput.trim();
    if (!trimmed) return;
    if (!prerequisiteCourses.some((c) => c.toLowerCase() === trimmed.toLowerCase())) {
      onPrerequisiteCoursesChange([...prerequisiteCourses, trimmed]);
    }
    setCustomCourseInput('');
  };

  const showPrerequisiteConfig =
    level === 'advanced' ||
    prerequisiteCourses.length > 0 ||
    Boolean(prerequisiteQualification) ||
    Boolean(prerequisiteNotes);

  return (
    <div className="space-y-3 pt-1">
      <div>
        <label className="text-[13px] font-semibold text-slate-800 dark:text-zinc-200 block">
          Course level &amp; prerequisites
        </label>
        <p className="text-[12px] text-slate-500 dark:text-zinc-400 mt-0.5">
          Advanced courses check that applicants meet the requirements below before enrolling.
        </p>
      </div>

      {/* Difficulty Level Selector */}
      <div className="inline-flex rounded-md border border-slate-300 dark:border-white/15 overflow-hidden divide-x divide-slate-300 dark:divide-white/15">
        {(['beginner', 'intermediate', 'advanced'] as CourseLevel[]).map((lvl) => {
          const active = level === lvl;
          const label = lvl === 'beginner' ? 'Beginner' : lvl === 'intermediate' ? 'Intermediate' : 'Advanced';
          return (
            <button
              key={lvl}
              type="button"
              onClick={() => onLevelChange(lvl)}
              className={`px-4 py-1.5 text-[13px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 font-semibold'
                  : 'bg-white dark:bg-[#0f0f12] text-slate-700 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-white/5'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {showPrerequisiteConfig && (
        <div className="space-y-3.5 pt-3 border-t border-slate-200/80 dark:border-white/10">
          {level === 'advanced' && (
            <p className="text-[12px] text-slate-600 dark:text-zinc-300 leading-relaxed">
              Applicants selecting this advanced course must complete the required courses or meet the minimum qualification listed below.
            </p>
          )}

          {/* Prerequisite Courses */}
          <div className="space-y-2">
            <label className="text-[12px] font-semibold text-slate-700 dark:text-zinc-300 block">
              Required prior courses
            </label>
            {allCourseChoices.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {allCourseChoices.map((courseName) => {
                  const selected = prerequisiteCourses.some(
                    (c) => c.toLowerCase() === courseName.toLowerCase()
                  );
                  return (
                    <button
                      key={courseName}
                      type="button"
                      onClick={() => togglePrereqCourse(courseName)}
                      className={`px-2.5 py-1 rounded-md border text-[12px] transition-colors cursor-pointer ${
                        selected
                          ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900 dark:border-white font-medium'
                          : 'bg-white dark:bg-[#0f0f12] text-slate-700 dark:text-zinc-300 border-slate-300 dark:border-white/15 hover:bg-slate-50 dark:hover:bg-white/5'
                      }`}
                    >
                      {selected ? `✓ ${courseName}` : courseName}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex gap-2 pt-0.5">
              <input
                type="text"
                placeholder="Add another course name (e.g. Core Java)"
                value={customCourseInput}
                onChange={(e) => setCustomCourseInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddCustomCourse();
                  }
                }}
                className="flex-1 h-9 px-3 text-[13px] border border-slate-300 dark:border-white/15 rounded-md bg-white dark:bg-[#0f0f12] text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-500 focus:outline-none focus:border-slate-500 dark:focus:border-white/40"
              />
              <button
                type="button"
                onClick={handleAddCustomCourse}
                className="h-9 px-3.5 rounded-md border border-slate-300 dark:border-white/15 bg-white dark:bg-[#0f0f12] hover:bg-slate-50 dark:hover:bg-white/5 text-slate-800 dark:text-zinc-200 text-[13px] font-medium cursor-pointer transition-colors shrink-0"
              >
                Add
              </button>
            </div>
          </div>

          {/* Minimum Academic Qualification */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1">
              <label className="text-[12px] font-semibold text-slate-700 dark:text-zinc-300 block">
                Minimum qualification
              </label>
              <select
                value={prerequisiteQualification}
                onChange={(e) => onPrerequisiteQualificationChange(e.target.value)}
                className="w-full h-9 px-3 text-[13px] border border-slate-300 dark:border-white/15 rounded-md bg-white dark:bg-[#0f0f12] text-slate-900 dark:text-white focus:outline-none focus:border-slate-500 dark:focus:border-white/40 cursor-pointer"
              >
                {QUALIFICATION_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[12px] font-semibold text-slate-700 dark:text-zinc-300 block">
                Notes for applicants (optional)
              </label>
              <input
                type="text"
                placeholder="e.g. Basic OOP experience expected"
                value={prerequisiteNotes}
                onChange={(e) => onPrerequisiteNotesChange(e.target.value)}
                className="w-full h-9 px-3 text-[13px] border border-slate-300 dark:border-white/15 rounded-md bg-white dark:bg-[#0f0f12] text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-500 focus:outline-none focus:border-slate-500 dark:focus:border-white/40"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CoursePrerequisiteEditor;
