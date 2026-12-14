import React, { useState } from 'react';
import { CourseLevel } from '../types';
import { QUALIFICATION_OPTIONS } from '../utils/prerequisiteUtils';
import { ShieldAlert, Plus, X, Layers } from 'lucide-react';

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
    <div className="space-y-3 bg-transparent dark:bg-transparent p-4 rounded-xl border border-slate-200 dark:border-white/10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <label className="text-xs font-bold text-slate-800 dark:text-zinc-200 flex items-center gap-1.5">
            <Layers className="w-4 h-4 text-indigo-500" />
            Course Difficulty Level & Prerequisites
          </label>
          <p className="text-[10.5px] text-slate-500 dark:text-zinc-400">
            Advanced courses enforce prerequisite validation during student registration and enrollment.
          </p>
        </div>
        {level === 'advanced' && (
          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-transparent text-indigo-700 dark:text-indigo-300 border border-indigo-500/30 w-fit">
            Prerequisite Check Active
          </span>
        )}
      </div>

      {/* Difficulty Level Selector */}
      <div className="grid grid-cols-3 gap-2">
        {(['beginner', 'intermediate', 'advanced'] as CourseLevel[]).map((lvl) => {
          const active = level === lvl;
          const label = lvl === 'beginner' ? 'Beginner' : lvl === 'intermediate' ? 'Intermediate' : 'Advanced';
          return (
            <button
              key={lvl}
              type="button"
              onClick={() => onLevelChange(lvl)}
              className={`px-3 py-2 rounded-lg border text-xs font-bold transition cursor-pointer bg-transparent dark:bg-transparent ${
                active
                  ? lvl === 'advanced'
                    ? 'border-indigo-500 text-indigo-700 dark:text-indigo-300 ring-1 ring-indigo-500/30'
                    : lvl === 'intermediate'
                    ? 'border-amber-500 text-amber-700 dark:text-amber-300 ring-1 ring-amber-500/30'
                    : 'border-emerald-500 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-500/30'
                  : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-zinc-400 hover:border-slate-300 dark:hover:border-white/20'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {showPrerequisiteConfig && (
        <div className="space-y-3 pt-2 border-t border-slate-200/80 dark:border-white/10">
          {level === 'advanced' && (
            <div className="flex items-start gap-2 p-2.5 rounded-lg bg-transparent dark:bg-transparent border border-indigo-300/70 dark:border-indigo-500/30 text-[11px] text-indigo-800 dark:text-indigo-200">
              <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5 text-indigo-600 dark:text-indigo-400" />
              <span>
                Students registering for this <strong>Advanced</strong> course must satisfy the prerequisite courses and/or minimum qualification below before enrollment is allowed.
              </span>
            </div>
          )}

          {/* Prerequisite Courses */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold text-slate-700 dark:text-zinc-300 block">
              Required Prerequisite Courses
            </label>
            {allCourseChoices.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {allCourseChoices.map((courseName) => {
                  const selected = prerequisiteCourses.some(
                    (c) => c.toLowerCase() === courseName.toLowerCase()
                  );
                  return (
                    <button
                      key={courseName}
                      type="button"
                      onClick={() => togglePrereqCourse(courseName)}
                      className={`px-2.5 py-1 rounded-md border text-[11px] font-semibold transition cursor-pointer flex items-center gap-1 ${
                        selected
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-transparent dark:bg-transparent text-slate-700 dark:text-zinc-300 border-slate-200 dark:border-white/10 hover:border-indigo-400'
                      }`}
                    >
                      <span>{courseName}</span>
                      {selected && <X className="w-3 h-3" />}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex gap-2 pt-1">
              <input
                type="text"
                placeholder="Add custom prerequisite (e.g. Core Java, Basic HTML/CSS)..."
                value={customCourseInput}
                onChange={(e) => setCustomCourseInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddCustomCourse();
                  }
                }}
                className="flex-1 px-3 py-1.5 text-xs border border-slate-200 dark:border-white/10 rounded-lg bg-transparent dark:bg-transparent text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-indigo-500/40"
              />
              <button
                type="button"
                onClick={handleAddCustomCourse}
                className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold inline-flex items-center gap-1 cursor-pointer hover:opacity-90 transition shrink-0"
              >
                <Plus className="w-3 h-3" />
                Add
              </button>
            </div>
          </div>

          {/* Minimum Academic Qualification */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-700 dark:text-zinc-300 block">
                Minimum Academic Qualification
              </label>
              <select
                value={prerequisiteQualification}
                onChange={(e) => onPrerequisiteQualificationChange(e.target.value)}
                className="w-full px-3 py-1.5 text-xs border border-slate-200 dark:border-white/10 rounded-lg bg-transparent dark:bg-transparent text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-indigo-500/40 cursor-pointer"
              >
                {QUALIFICATION_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-700 dark:text-zinc-300 block">
                Prerequisite Note (Optional)
              </label>
              <input
                type="text"
                placeholder="e.g. Prior coding experience in OOP required"
                value={prerequisiteNotes}
                onChange={(e) => onPrerequisiteNotesChange(e.target.value)}
                className="w-full px-3 py-1.5 text-xs border border-slate-200 dark:border-white/10 rounded-lg bg-transparent dark:bg-transparent text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-indigo-500/40"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CoursePrerequisiteEditor;
