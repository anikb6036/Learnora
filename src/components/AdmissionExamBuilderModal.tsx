import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { MODAL_BACKDROP_MOTION, MODAL_SPRING_MOTION } from '../utils/modalMotion';
import {
  X,
  Plus,
  Trash2,
  CheckCircle2,
  FileText,
  Clock,
  Award,
  Mic,
  BookOpen,
  RotateCcw,
  AlertCircle,
} from 'lucide-react';
import { AdmissionExamConfig, AdmissionExamQuestion } from '../types';

export const DEFAULT_ADMISSION_EXAM_CONFIG: AdmissionExamConfig = {
  examTitle: 'English Placement Assessment',
  passingScore: 25,
  durationMinutes: 20,
  readingPassage:
    "The Amazon Rainforest is often called the 'lungs of the Earth' because it draws in a lot of carbon dioxide and breathes out oxygen. Many unique animals live there, like the colorful toucan and the slow-moving sloth. Learning about these forests helps us understand why we need to protect our planet's wildlife.",
  includeSpeakingSection: true,
  speakingPrompt:
    "In an increasingly interconnected global economy, the mastery of articulate communication serves as the fundamental bridge between disparate perspectives. By cultivating both rigorous analytical reasoning and empathetic active listening, we empower ourselves to formulate solutions for our world's most critical academic and social challenges.",
  questions: [
    {
      id: 'default-q1',
      question: "Why is the Amazon Rainforest called the 'lungs of the Earth'?",
      options: [
        'It has many rivers.',
        'It breathes out oxygen and helps the planet.',
        'It is very large.',
        'It has a lot of trees for climbing.',
      ],
      correctOptionIndex: 1,
    },
    {
      id: 'default-q2',
      question: 'Which two animals are mentioned as living in the rainforest?',
      options: [
        'Lions and elephants',
        'Bears and wolves',
        'Toucans and sloths',
        'Monkeys and snakes',
      ],
      correctOptionIndex: 2,
    },
    {
      id: 'default-q3',
      question: 'What is the Amazon Rainforest often called?',
      options: [
        'The heart of the world',
        'The lungs of the Earth',
        'The brain of the planet',
        'The crown of nature',
      ],
      correctOptionIndex: 1,
    },
    {
      id: 'default-q4',
      question: 'Why do we need to learn about these forests?',
      options: [
        'To find hidden treasures',
        "To understand why we need to protect our planet's wildlife",
        'To build new houses',
        'To catch wild animals for zoos',
      ],
      correctOptionIndex: 1,
    },
  ],
};

interface AdmissionExamBuilderModalProps {
  isOpen: boolean;
  onClose: () => void;
  courseName?: string;
  initialConfig?: AdmissionExamConfig;
  onSave: (config: AdmissionExamConfig) => void;
}

const OPTION_LABELS = ['A', 'B', 'C', 'D'] as const;

const createBlankQuestion = (index: number): AdmissionExamQuestion => ({
  id: `exam-q-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`,
  question: '',
  options: ['', '', '', ''],
  correctOptionIndex: 0,
});

export default function AdmissionExamBuilderModal({
  isOpen,
  onClose,
  courseName,
  initialConfig,
  onSave,
}: AdmissionExamBuilderModalProps) {
  const [examTitle, setExamTitle] = useState('');
  const [passingScore, setPassingScore] = useState('25');
  const [durationMinutes, setDurationMinutes] = useState('20');
  const [readingPassage, setReadingPassage] = useState('');
  const [includeSpeakingSection, setIncludeSpeakingSection] = useState(false);
  const [speakingPrompt, setSpeakingPrompt] = useState('');
  const [questions, setQuestions] = useState<AdmissionExamQuestion[]>([createBlankQuestion(1)]);
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setValidationError(null);
    if (initialConfig && initialConfig.questions && initialConfig.questions.length > 0) {
      setExamTitle(initialConfig.examTitle || (courseName ? `${courseName} Admission Exam` : 'Course Admission Exam'));
      setPassingScore(String(initialConfig.passingScore ?? 25));
      setDurationMinutes(String(initialConfig.durationMinutes ?? 20));
      setReadingPassage(initialConfig.readingPassage || '');
      setIncludeSpeakingSection(!!initialConfig.includeSpeakingSection);
      setSpeakingPrompt(initialConfig.speakingPrompt || '');
      setQuestions(
        initialConfig.questions.map((q, idx) => ({
          id: q.id || `exam-q-${idx + 1}`,
          question: q.question || '',
          options: [
            q.options?.[0] || '',
            q.options?.[1] || '',
            q.options?.[2] || '',
            q.options?.[3] || '',
          ],
          correctOptionIndex:
            typeof q.correctOptionIndex === 'number' && q.correctOptionIndex >= 0 && q.correctOptionIndex <= 3
              ? q.correctOptionIndex
              : 0,
        }))
      );
    } else {
      setExamTitle(courseName ? `${courseName} Admission Exam` : 'Course Admission Exam');
      setPassingScore('40');
      setDurationMinutes('20');
      setReadingPassage('');
      setIncludeSpeakingSection(false);
      setSpeakingPrompt('');
      setQuestions([createBlankQuestion(1), createBlankQuestion(2)]);
    }
  }, [isOpen, initialConfig, courseName]);

  const handleLoadDefaultTemplate = () => {
    setExamTitle(DEFAULT_ADMISSION_EXAM_CONFIG.examTitle || 'English Placement Assessment');
    setPassingScore(String(DEFAULT_ADMISSION_EXAM_CONFIG.passingScore ?? 25));
    setDurationMinutes(String(DEFAULT_ADMISSION_EXAM_CONFIG.durationMinutes ?? 20));
    setReadingPassage(DEFAULT_ADMISSION_EXAM_CONFIG.readingPassage || '');
    setIncludeSpeakingSection(!!DEFAULT_ADMISSION_EXAM_CONFIG.includeSpeakingSection);
    setSpeakingPrompt(DEFAULT_ADMISSION_EXAM_CONFIG.speakingPrompt || '');
    setQuestions(
      DEFAULT_ADMISSION_EXAM_CONFIG.questions.map((q, idx) => ({
        ...q,
        id: `exam-q-${Date.now()}-${idx}`,
        options: [...q.options] as [string, string, string, string],
      }))
    );
    setValidationError(null);
  };

  const handleAddQuestion = () => {
    setQuestions(prev => [...prev, createBlankQuestion(prev.length + 1)]);
    setValidationError(null);
  };

  const handleRemoveQuestion = (qId: string) => {
    if (questions.length <= 1) {
      setValidationError('At least 1 question is required when admission exam is enabled.');
      return;
    }
    setQuestions(prev => prev.filter(q => q.id !== qId));
    setValidationError(null);
  };

  const updateQuestionField = (qId: string, field: 'question' | 'correctOptionIndex', value: string | number) => {
    setQuestions(prev =>
      prev.map(q => (q.id === qId ? { ...q, [field]: value } : q))
    );
  };

  const updateOptionText = (qId: string, optIdx: number, value: string) => {
    setQuestions(prev =>
      prev.map(q => {
        if (q.id !== qId) return q;
        const nextOptions = [...q.options] as [string, string, string, string];
        nextOptions[optIdx] = value;
        return { ...q, options: nextOptions };
      })
    );
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();

    const rawPassing = parseInt(passingScore, 10);
    const parsedPassing = Number.isNaN(rawPassing) ? 25 : Math.max(0, Math.min(100, rawPassing));
    const rawDuration = parseInt(durationMinutes, 10);
    const parsedDuration = Number.isNaN(rawDuration) ? 20 : Math.max(5, Math.min(180, rawDuration));

    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      if (!q.question.trim()) {
        setValidationError(`Question ${i + 1} text cannot be empty.`);
        return;
      }
      const emptyOpt = q.options.findIndex(opt => !opt.trim());
      if (emptyOpt !== -1) {
        setValidationError(`Question ${i + 1}, Option ${OPTION_LABELS[emptyOpt]} cannot be empty.`);
        return;
      }
    }

    const cleanedQuestions: AdmissionExamQuestion[] = questions.map((q, idx) => ({
      id: q.id || `exam-q-${idx + 1}`,
      question: q.question.trim(),
      options: [
        q.options[0].trim(),
        q.options[1].trim(),
        q.options[2].trim(),
        q.options[3].trim(),
      ],
      correctOptionIndex: q.correctOptionIndex,
    }));

    onSave({
      examTitle: examTitle.trim() || (courseName ? `${courseName} Admission Exam` : 'Admission Exam'),
      passingScore: parsedPassing,
      durationMinutes: parsedDuration,
      readingPassage: readingPassage.trim() || undefined,
      includeSpeakingSection,
      speakingPrompt: includeSpeakingSection ? (speakingPrompt.trim() || undefined) : undefined,
      questions: cleanedQuestions,
    });
    onClose();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="admission-exam-builder-modal"
          {...MODAL_BACKDROP_MOTION}
          className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs"
        >
          <motion.div
            {...MODAL_SPRING_MOTION}
            className="w-full max-w-4xl bg-white dark:bg-[#09090B] border border-slate-200 dark:border-white/10 rounded-xl shadow-2xl flex flex-col max-h-[90vh] overflow-hidden font-sans"
          >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-zinc-950 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-amber-500/15 border border-amber-500/25 flex items-center justify-center text-amber-600 dark:text-amber-400">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Configure Admission Exam {courseName ? `— ${courseName}` : ''}
              </h3>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                Customize questions, passing criteria, and sections specifically for this course.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleLoadDefaultTemplate}
              className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-zinc-900 text-slate-700 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800 transition flex items-center gap-1.5 cursor-pointer"
              title="Load built-in English Placement Exam questions to edit"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Load English Template
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5 transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <form id="admission-exam-builder-form" onSubmit={handleSave} className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Exam Settings Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10">
            <div className="space-y-1 md:col-span-1">
              <label className="text-xs font-bold text-slate-700 dark:text-zinc-300 flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5 text-amber-500" />
                Exam Title
              </label>
              <input
                type="text"
                placeholder="e.g. Python Technical Screening"
                value={examTitle}
                onChange={e => setExamTitle(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-white/15 rounded-lg bg-white dark:bg-[#050507] text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-amber-500/40"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700 dark:text-zinc-300 flex items-center gap-1.5">
                <Award className="w-3.5 h-3.5 text-emerald-500" />
                Passing Score (%)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={passingScore}
                  onChange={e => setPassingScore(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-white/15 rounded-lg bg-white dark:bg-[#050507] text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-amber-500/40 font-semibold"
                />
                <div className="flex gap-1 shrink-0">
                  {[25, 50, 75].map(pct => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => setPassingScore(String(pct))}
                      className={`px-2 py-1 text-[10px] font-bold rounded border cursor-pointer transition ${
                        Number(passingScore) === pct
                          ? 'bg-amber-500 text-white border-amber-500'
                          : 'bg-white dark:bg-zinc-900 text-slate-600 dark:text-zinc-400 border-slate-200 dark:border-white/10'
                      }`}
                    >
                      {pct}%
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700 dark:text-zinc-300 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-blue-500" />
                Time Limit (Minutes)
              </label>
              <input
                type="number"
                min={5}
                max={180}
                value={durationMinutes}
                onChange={e => setDurationMinutes(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-white/15 rounded-lg bg-white dark:bg-[#050507] text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-amber-500/40 font-semibold"
              />
            </div>

            {/* Optional Reading Passage */}
            <div className="md:col-span-3 space-y-1 pt-2 border-t border-slate-200/70 dark:border-white/10">
              <label className="text-xs font-bold text-slate-700 dark:text-zinc-300 block">
                Reference Passage / Exam Instructions <span className="font-normal text-slate-400">(Optional — leave empty for direct MCQs)</span>
              </label>
              <textarea
                rows={2}
                placeholder="Optional paragraph or problem brief shown above the questions..."
                value={readingPassage}
                onChange={e => setReadingPassage(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-white/15 rounded-lg bg-white dark:bg-[#050507] text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-amber-500/40 resize-y"
              />
            </div>

            {/* Optional Speaking Assessment Toggle */}
            <div className="md:col-span-3 pt-2 border-t border-slate-200/70 dark:border-white/10 space-y-2.5">
              <label className="flex items-center gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includeSpeakingSection}
                  onChange={e => setIncludeSpeakingSection(e.target.checked)}
                  className="rounded text-amber-500 focus:ring-amber-500/20 w-4 h-4 cursor-pointer"
                />
                <span className="text-xs font-bold text-slate-700 dark:text-zinc-300 flex items-center gap-1.5">
                  <Mic className="w-3.5 h-3.5 text-amber-500" />
                  Include Spoken Voice Pronunciation Section (50% MCQ + 50% Speaking)
                </span>
              </label>
              {includeSpeakingSection && (
                <textarea
                  rows={2}
                  placeholder="Optional custom sentence/paragraph for the student to read aloud (defaults to built-in academic prompt if empty)..."
                  value={speakingPrompt}
                  onChange={e => setSpeakingPrompt(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-white/15 rounded-lg bg-white dark:bg-[#050507] text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-amber-500/40"
                />
              )}
            </div>
          </div>

          {/* Questions List */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                  Multiple-Choice Questions ({questions.length})
                </h4>
                <p className="text-xs text-slate-500 dark:text-zinc-400">
                  Add questions specific to this course and mark the correct option (A, B, C, or D).
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddQuestion}
                className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 text-xs font-bold rounded-lg flex items-center gap-1.5 transition cursor-pointer shadow-xs"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Question
              </button>
            </div>

            <div className="space-y-4">
              {questions.map((q, qIdx) => (
                <div
                  key={q.id}
                  className="p-4 rounded-xl bg-white dark:bg-[#0d0d10] border border-slate-200 dark:border-white/10 space-y-3 shadow-2xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2.5 py-0.5 rounded bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20 text-[11px] font-bold">
                      Question {qIdx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveQuestion(q.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg transition cursor-pointer"
                      title="Remove Question"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div>
                    <input
                      type="text"
                      placeholder={`Enter question ${qIdx + 1} prompt...`}
                      value={q.question}
                      onChange={e => updateQuestionField(q.id, 'question', e.target.value)}
                      className="w-full px-3 py-2 text-xs font-semibold border border-slate-300 dark:border-white/15 rounded-lg bg-slate-50 dark:bg-[#050507] text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-amber-500/40"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {OPTION_LABELS.map((label, optIdx) => {
                      const isCorrect = q.correctOptionIndex === optIdx;
                      return (
                        <div
                          key={label}
                          className={`flex items-center gap-2 p-2 rounded-lg border transition ${
                            isCorrect
                              ? 'border-emerald-500 bg-emerald-500/5 ring-1 ring-emerald-500/25'
                              : 'border-slate-200 dark:border-white/10 bg-slate-50/50 dark:bg-[#050507]'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => updateQuestionField(q.id, 'correctOptionIndex', optIdx)}
                            className={`w-6 h-6 rounded-md text-[11px] font-bold flex items-center justify-center shrink-0 cursor-pointer transition ${
                              isCorrect
                                ? 'bg-emerald-600 text-white shadow-xs'
                                : 'bg-white dark:bg-zinc-900 text-slate-500 dark:text-zinc-400 border border-slate-200 dark:border-white/10 hover:border-emerald-400'
                            }`}
                            title={`Mark Option ${label} as Correct Answer`}
                          >
                            {isCorrect ? <CheckCircle2 className="w-3.5 h-3.5" /> : label}
                          </button>
                          <input
                            type="text"
                            placeholder={`Option ${label}`}
                            value={q.options[optIdx]}
                            onChange={e => updateOptionText(q.id, optIdx, e.target.value)}
                            className="flex-1 bg-transparent text-xs text-slate-900 dark:text-white focus:outline-none min-w-0"
                          />
                        </div>
                      );
                    })}
                  </div>
                  <p className="text-[10px] text-slate-400 dark:text-zinc-500">
                    Click A, B, C, or D on the left of an option to mark it as the correct answer (currently{' '}
                    <strong className="text-emerald-600 dark:text-emerald-400">
                      Option {OPTION_LABELS[q.correctOptionIndex]}
                    </strong>
                    ).
                  </p>
                </div>
              ))}
            </div>
          </div>

          {validationError && (
            <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/40 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{validationError}</span>
            </div>
          )}
        </form>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-zinc-950 shrink-0">
          <span className="text-xs text-slate-500 dark:text-zinc-400">
            {questions.length} question{questions.length === 1 ? '' : 's'} • Pass at {passingScore || 25}% •{' '}
            {includeSpeakingSection ? 'MCQs + Speaking' : 'MCQ Only'}
          </span>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800 transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="admission-exam-builder-form"
              className="px-5 py-2 text-xs font-bold rounded-lg bg-amber-500 hover:bg-amber-600 text-white transition cursor-pointer shadow-xs"
            >
              Save Exam Questions
            </button>
          </div>
        </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
