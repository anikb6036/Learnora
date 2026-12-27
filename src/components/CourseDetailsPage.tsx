import React, { useState, useEffect } from 'react';
import { 
  ArrowLeft, ArrowRight, ChevronDown, ChevronUp
} from 'lucide-react';
import { Course, UserAccount } from '../types';
import { getCoursePrerequisiteMeta } from '../utils/prerequisiteUtils';

interface CourseDetailsPageProps {
  courseId: string;
  courses: Course[];
  users?: UserAccount[];
  onBack: () => void;
  onEnroll: (course: Course) => void;
  isDark?: boolean;
}

const PROGRAM_PROFILES: Record<string, Partial<Course>> = {
  'business-systems': {
    id: 'business-systems',
    name: 'Business Systems & AI Product Management',
    code: 'BS_PM',
    batchNumber: 'stb_008',
    description: 'Master enterprise product architecture, agile workflows, AI business integrations, process engineering, data analytics, and corporate strategy.',
    fee: 13999,
    durationWeeks: '12',
    status: 'upcoming',
    imageUrl: 'https://images.unsplash.com/photo-1507679799987-c73779587ccf?w=600&auto=format&fit=crop&q=80',
    roadmap: [
      { month: 1, title: 'Enterprise System Architecture & Agile Workflows', description: 'Core business process modeling, agile product ownership, requirements gathering, and system specification.' },
      { month: 2, title: 'AI-Powered Business Analytics & Automation', description: 'Integrating predictive analytics, LLM automation tools, SQL data pipelines, and executive KPI dashboards.' },
      { month: 3, title: 'Product Strategy & Roadmapping', description: 'Market analysis, user journey mapping, feature prioritization, unit economics, and competitive intelligence.' },
      { month: 4, title: 'ERP & CRM System Integrations', description: 'Hands-on enterprise tool integrations including Salesforce, SAP API patterns, and custom REST middleware.' },
      { month: 5, title: 'Corporate Governance & Risk Security', description: 'Compliance frameworks (GDPR, SOC2), enterprise data privacy, and operational risk mitigation.' },
      { month: 6, title: 'Executive Capstone & Placement', description: 'End-to-end strategic product pitch presentation, resume review, and executive placement interview prep.' }
    ]
  },
  'arts-ux': {
    id: 'arts-ux',
    name: 'Arts & Executive Product UX Design',
    code: 'UIUX',
    batchNumber: 'stb_005',
    description: 'Comprehensive design academy covering user experience research, high-fidelity Figma prototyping, design systems, visual hierarchy, and interaction design.',
    fee: 8999,
    durationWeeks: '12',
    status: 'ongoing',
    imageUrl: 'https://images.unsplash.com/photo-1561070791-26c113006238?w=600&auto=format&fit=crop&q=80',
    roadmap: [
      { month: 1, title: 'UX Research & Information Architecture', description: 'User interviews, card sorting, persona creation, wireframing, and user flow mapping.' },
      { month: 2, title: 'High-Fidelity Figma Prototyping', description: 'Advanced Figma components, auto-layout 5.0, variables, micro-interactions, and smart animation.' },
      { month: 3, title: 'Enterprise Design Systems & Accessibility', description: 'Building scalable tokenized design systems, color science, typography scales, and WCAG AA compliance.' },
      { month: 4, title: 'Mobile-First App & Web Layouts', description: 'Designing responsive interfaces across iOS, Android, desktop, and foldable form factors.' },
      { month: 5, title: 'Design Handoff & Developer Alignment', description: 'Spec documentation, asset export optimization, and collaborating with frontend engineers.' },
      { month: 6, title: 'Industry Portfolio & Design Review', description: 'Constructing a world-class Behance/Dribbble case study portfolio with direct design lead feedback.' }
    ]
  },
  'web-design': {
    id: 'web-design',
    name: 'Web Design & Modern Frontend Engineering',
    code: 'JS',
    batchNumber: 'stb_002',
    description: 'Craft responsive, high-performance web applications using React 18, TypeScript, Tailwind CSS, animation systems, and web graphics.',
    fee: 11999,
    durationWeeks: '12',
    status: 'ongoing',
    imageUrl: 'https://images.unsplash.com/photo-1542831371-29b0f74f9713?w=600&auto=format&fit=crop&q=80',
    roadmap: [
      { month: 1, title: 'Modern HTML5, CSS3 Grid/Flexbox & Layout Math', description: 'Mastering visual web layouts, typography, CSS custom properties, and responsive design.' },
      { month: 2, title: 'JavaScript ES6+ Async Pipelines & DOM Architecture', description: 'Asynchronous JavaScript, Fetch API, DOM manipulation, closures, and performance profiling.' },
      { month: 3, title: 'React 18 Framework, State Engines & Tailwind CSS', description: 'Component architecture, custom React hooks, global state, and utility-first Tailwind styling.' },
      { month: 4, title: 'UI Animation Systems & Interactive Graphics', description: 'Framer Motion / Motion engine, SVG manipulation, canvas rendering, and micro-interactions.' },
      { month: 5, title: 'Performance Optimization & Web Vitals', description: 'Core Web Vitals tuning, code splitting, lazy loading, SEO metadata, and Lighthouse 100 scores.' },
      { month: 6, title: 'Production Client Project & Web Launch', description: 'Deploying custom client web apps to production CDN with SSL, domain setup, and portfolio audit.' }
    ]
  },
  'sde': {
    id: 'sde',
    name: 'Software Development Engineering (SDE)',
    code: 'JAVA',
    batchNumber: 'stb_001',
    description: 'End-to-end full stack software engineering covering Java/TypeScript backend services, DSA, system design, databases, and CI/CD.',
    fee: 14999,
    durationWeeks: '12',
    status: 'ongoing',
    imageUrl: 'https://images.unsplash.com/photo-1555066931-4365d14bab8c?w=600&auto=format&fit=crop&q=80',
    roadmap: [
      { month: 1, title: 'Data Structures, Algorithms & Time Complexity', description: 'Arrays, LinkedLists, Trees, Graphs, Sorting algorithms, and Big-O asymptotic analysis.' },
      { month: 2, title: 'Object-Oriented Design & Clean Code Patterns', description: 'SOLID principles, design patterns, modular Java/TypeScript backend, and unit testing.' },
      { month: 3, title: 'Microservices, RESTful APIs & Cloud Databases', description: 'Building scalable Express/Spring Boot microservices, SQL queries, and ORM integrations.' },
      { month: 4, title: 'System Architecture & Distributed Systems', description: 'Caching with Redis, load balancers, message queues (Kafka), and database sharding.' },
      { month: 5, title: 'DevOps Pipelines, Docker Containerization & Security', description: 'Docker images, CI/CD GitHub Actions, Cloud Run deployment, and OAuth2 security.' },
      { month: 6, title: 'High-Throughput Production Capstone & SDE Placement', description: 'Building a distributed cloud application, resume building, mock interviews, and job referrals.' }
    ]
  },
  'datascience': {
    id: 'datascience',
    name: 'Data Science, Machine Learning & AI Engineering',
    code: 'PY',
    batchNumber: 'stb_003',
    description: 'Master Python, statistical modeling, neural networks, LLM integrations, PyTorch, and predictive data pipelines.',
    fee: 12999,
    durationWeeks: '12',
    status: 'ongoing',
    imageUrl: 'https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?w=600&auto=format&fit=crop&q=80',
    roadmap: [
      { month: 1, title: 'Advanced Python, NumPy, Pandas & Data Wrangling', description: 'Data cleaning, matrix operations, exploratory data analysis, and visualization.' },
      { month: 2, title: 'Exploratory Data Analysis & Statistical Modeling', description: 'Hypothesis testing, probability distributions, regression analysis, and statistical inference.' },
      { month: 3, title: 'Machine Learning Algorithms & Scikit-Learn', description: 'Supervised & unsupervised learning, decision trees, random forests, and SVM classification.' },
      { month: 4, title: 'Deep Learning with PyTorch & Neural Architectures', description: 'Convolutional neural networks, recurrent networks, transformers, and model optimization.' },
      { month: 5, title: 'Generative AI, Prompt Engineering & LLMs', description: 'Integrating Gemini API, RAG vector databases (Pinecone/Faiss), and fine-tuning models.' },
      { month: 6, title: 'End-to-End AI Application Build & Deployment', description: 'Deploying production ML models as API endpoints with monitoring and continuous retraining.' }
    ]
  },
  'cybersecurity': {
    id: 'cybersecurity',
    name: 'Cybersecurity Professional & Cloud Systems',
    code: 'CYBER',
    batchNumber: 'stb_006',
    description: 'Linux architectures, network security protocols, vulnerability analysis, ethical hacking, and cloud defense.',
    fee: 15999,
    durationWeeks: '12',
    status: 'ongoing',
    imageUrl: 'https://images.unsplash.com/photo-1550751827-4bd374c3f58b?w=600&auto=format&fit=crop&q=80',
    roadmap: [
      { month: 1, title: 'Linux Administration & Command Line Security', description: 'System calls, user permissions, Bash scripting, process isolation, and SSH hardening.' },
      { month: 2, title: 'Network Protocols & Packet Inspection', description: 'TCP/IP stack, Wireshark packet capture, firewall configuration, and DNS security.' },
      { month: 3, title: 'Vulnerability Assessment & Penetration Testing', description: 'OWASP Top 10, Nmap scanning, Metasploit basics, and ethical hacking methodologies.' },
      { month: 4, title: 'Cloud Infrastructure Defense & Identity Management', description: 'AWS/GCP IAM policies, VPC peering, KMS encryption, and zero-trust security architecture.' },
      { month: 5, title: 'Incident Response & Digital Forensics', description: 'Log analysis, SIEM tools, threat intelligence, and post-breach mitigation.' },
      { month: 6, title: 'Security Certification & Industry Placement', description: 'CompTIA Security+ / CEH mock exams, capstone audit report, and security analyst prep.' }
    ]
  }
};

export default function CourseDetailsPage({ courseId, courses, users = [], onBack, onEnroll, isDark }: CourseDetailsPageProps) {
  const normalizedSlug = courseId ? decodeURIComponent(courseId).toLowerCase().trim() : '';
  const profileMatch = PROGRAM_PROFILES[normalizedSlug];

  const matchedFromCourses = courses.find(
    c => c.id === courseId || c.code === courseId || c.name.toLowerCase() === normalizedSlug || c.code?.toLowerCase() === normalizedSlug
  );

  // Always prefer real published courses over static fallback profiles
  const selectedCourse: Course | undefined = matchedFromCourses
    ? matchedFromCourses
    : profileMatch
    ? ({ ...profileMatch } as Course)
    : undefined;

  const enrolledCount = selectedCourse
    ? users.filter(u => {
        if (u.role !== 'student') return false;
        const uCourse = (u.course || '').trim().toLowerCase();
        const uBatch = (u.batch || '').trim().toLowerCase();
        const cName = (selectedCourse.name || '').trim().toLowerCase();
        const cCode = (selectedCourse.code || '').trim().toLowerCase();
        const cBatch = (selectedCourse.batchNumber || '').trim().toLowerCase();
        return (
          (cName && uCourse === cName) ||
          (cCode && uCourse === cCode) ||
          (cBatch && (uBatch === cBatch || uBatch === `batch ${cBatch}`))
        );
      }).length
    : 0;

  const [expandedSyllabusIdx, setExpandedSyllabusIdx] = useState<number | null>(0);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [courseId]);

  const formatDisplayDate = (raw?: string): string => {
    if (!raw) return 'To be announced';
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw.trim());
    if (!match) return raw;
    const d = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    if (Number.isNaN(d.getTime())) return raw;
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  };

  if (!selectedCourse) {
    return (
      <div className={`min-h-screen flex items-center justify-center bg-[#FAF9F6] dark:bg-[#0D0D0F] text-slate-900 dark:text-zinc-100 px-6 ${isDark ? 'dark' : ''}`}>
        <div className="text-center space-y-4 max-w-md py-12 border-t border-b border-slate-200 dark:border-white/10">
          <p className="text-xs font-medium text-slate-500 dark:text-zinc-400">Course registry</p>
          <h2 className="font-serif text-3xl font-bold text-slate-900 dark:text-white tracking-tight">
            Course not found
          </h2>
          <p className="text-sm text-slate-600 dark:text-zinc-400 leading-relaxed">
            The requested course or batch could not be found. It may have been removed or renamed.
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={onBack}
              className="px-5 py-2.5 bg-[#5D1E21] hover:bg-[#4A1719] text-white dark:bg-[#F5F2EC] dark:hover:bg-white dark:text-slate-900 rounded-md font-medium text-sm transition-colors cursor-pointer whitespace-nowrap"
            >
              Return to all courses
            </button>
          </div>
        </div>
      </div>
    );
  }

  const isWeeks =
    selectedCourse.durationUnit === 'weeks' ||
    (!selectedCourse.durationUnit && selectedCourse.durationWeeks && !selectedCourse.durationMonths);
  const durationLabel = isWeeks
    ? `${selectedCourse.durationMonths || selectedCourse.durationWeeks || 12} Weeks`
    : `${selectedCourse.durationMonths || 6} Months`;

  const getCourseRoadmap = () => [
    { month: 1, title: 'Foundations & Development Tooling', description: 'Introduction to core industry architecture, environment setup, CLI tools, and version control best practices.' },
    { month: 2, title: 'Core Principles & Algorithms', description: 'Deep dive into fundamental algorithms, data flow design, and modular code patterns.' },
    { month: 3, title: 'Advanced Frameworks & Architecture', description: 'Building high-throughput scalable systems, state management, and real-time backend communication.' },
    { month: 4, title: 'Practical Application & Live Micro-Projects', description: 'Hands-on construction of industry-ready modules with continuous proctored evaluations.' },
    { month: 5, title: 'Optimization, Security & Testing', description: 'Performance profiling, vulnerability mitigation, automated end-to-end testing, and deployment pipelines.' },
    { month: 6, title: 'Capstone Project & Career Placement', description: 'End-to-end production build deployment, portfolio audit, and 1-on-1 career placement guidance.' }
  ];

  const roadmapData =
    selectedCourse.roadmap && selectedCourse.roadmap.length > 0
      ? selectedCourse.roadmap
      : getCourseRoadmap();

  const isMonthly = selectedCourse.paymentMode === 'monthly';
  const hasAdmissionFee = Boolean(
    selectedCourse.admissionFeeEnabled && Number(selectedCourse.admissionFee) > 0
  );
  const admissionFeeAmt = hasAdmissionFee ? Math.round(Number(selectedCourse.admissionFee)) : 0;
  const courseFeeAmt = Number(selectedCourse.fee ?? 14999);
  const requiresExam = selectedCourse.requiresAdmissionExam !== false;
  const examPass = selectedCourse.admissionExam?.passingScore;
  const examQCount = selectedCourse.admissionExam?.questions?.length;
  const prereqMeta = getCoursePrerequisiteMeta(
    selectedCourse.name,
    selectedCourse.batchNumber,
    courses
  );
  const levelLabel = prereqMeta.level.charAt(0).toUpperCase() + prereqMeta.level.slice(1);
  const prereqParts = [
    ...prereqMeta.prerequisiteCourses,
    prereqMeta.prerequisiteQualification
  ].filter(Boolean);

  const statusHeadline =
    selectedCourse.status === 'ongoing'
      ? 'Ongoing batch'
      : selectedCourse.status === 'completed'
        ? 'Batch completed'
        : 'Admissions open';

  const statusDescription =
    selectedCourse.status === 'ongoing'
      ? 'Ongoing — classes are active'
      : selectedCourse.status === 'completed'
        ? 'Completed cohort'
        : 'Upcoming — open for applications';

  const detailItems = [
    {
      label: isMonthly ? 'Monthly course fee' : 'Course fee',
      value: isMonthly
        ? `₹${courseFeeAmt.toLocaleString('en-IN')} / month`
        : `₹${courseFeeAmt.toLocaleString('en-IN')}`,
      note: isMonthly
        ? hasAdmissionFee
          ? 'Charged monthly starting from month 2 after admission.'
          : 'Paid monthly to keep classroom access active.'
        : 'Single one-time payment for full course access.'
    },
    {
      label: 'Admission fee',
      value: hasAdmissionFee
        ? `₹${admissionFeeAmt.toLocaleString('en-IN')}`
        : 'Free',
      note: hasAdmissionFee
        ? isMonthly
          ? 'One-time fee on joining to confirm your seat and unlock month 1.'
          : 'Separate one-time registration fee paid on joining.'
        : 'No joining or registration fee required.'
    },
    {
      label: 'Course duration',
      value: durationLabel,
      note: `${roadmapData.length} structured ${roadmapData.length === 1 ? 'module' : 'modules'} in the syllabus.`
    },
    {
      label: 'Admission exam',
      value: requiresExam ? 'Required' : 'Not required',
      note: requiresExam
        ? [
            examQCount ? `${examQCount} questions` : 'Entrance assessment',
            examPass !== undefined ? `pass mark ${examPass}%` : null
          ]
            .filter(Boolean)
            .join(' · ')
        : 'Direct admission without an entrance test.'
    },
    {
      label: 'Batch & code',
      value: selectedCourse.batchNumber
        ? `${selectedCourse.batchNumber}${selectedCourse.code ? ` · ${selectedCourse.code}` : ''}`
        : selectedCourse.code || 'Standard batch',
      note: statusDescription
    },
    {
      label: 'Start date',
      value: formatDisplayDate(selectedCourse.publishDate),
      note: selectedCourse.admissionLastDate
        ? `Apply by ${formatDisplayDate(selectedCourse.admissionLastDate)}`
        : 'Admissions open while seats remain.'
    },
    {
      label: 'Level & eligibility',
      value: levelLabel,
      note:
        prereqParts.length > 0
          ? prereqParts.join(' · ')
          : 'Open to all learners — no prior course required.'
    },
    {
      label: 'Free trial',
      value: selectedCourse.trialDays
        ? `${selectedCourse.trialDays} ${selectedCourse.trialDays === 1 ? 'day' : 'days'} included`
        : 'None',
      note: selectedCourse.trialDays
        ? 'Try the course before your first payment is due.'
        : 'Standard admission fee applies when joining.'
    }
  ];

  return (
    <div className={`min-h-screen bg-white dark:bg-[#0C0C0E] text-slate-900 dark:text-zinc-100 font-sans ${isDark ? 'dark' : ''}`}>
      {/* Quiet Top Bar */}
      <header className="sticky top-0 z-40 w-full bg-[#F7F6F2]/95 dark:bg-[#111113]/95 backdrop-blur-sm border-b border-slate-200/90 dark:border-white/10">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 h-14 flex items-center justify-between gap-6">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-slate-700 dark:text-zinc-300 hover:text-slate-950 dark:hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to courses</span>
          </button>

          <div className="flex items-center gap-5 shrink-0">
            {selectedCourse.batchNumber && (
              <span className="hidden sm:inline text-xs font-mono text-slate-500 dark:text-zinc-400 whitespace-nowrap">
                Batch {selectedCourse.batchNumber}
              </span>
            )}
            <button
              type="button"
              onClick={() => onEnroll(selectedCourse)}
              className="px-4 py-2 bg-[#5D1E21] hover:bg-[#491619] dark:bg-[#F5F2EC] dark:hover:bg-white text-white dark:text-slate-900 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Apply now
            </button>
          </div>
        </div>
      </header>

      {/* Warm Editorial Masthead */}
      <section className="bg-[#F7F6F2] dark:bg-[#111113] border-b border-slate-200/90 dark:border-white/10">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 py-10 sm:py-14 space-y-4">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-600 dark:text-zinc-400">
            <span className="font-mono text-slate-700 dark:text-zinc-300">
              {selectedCourse.code || 'COHORT'}
            </span>
            <span aria-hidden="true" className="text-slate-400 dark:text-zinc-600">·</span>
            <span className="tabular-nums">
              {enrolledCount > 0
                ? `${enrolledCount} enrolled ${enrolledCount === 1 ? 'student' : 'students'}`
                : 'New cohort'}
            </span>
            <span aria-hidden="true" className="text-slate-400 dark:text-zinc-600">·</span>
            <span>{statusHeadline}</span>
          </div>

          <h1 className="font-serif text-[clamp(2.25rem,4.5vw,3.5rem)] font-bold text-slate-950 dark:text-white tracking-tight leading-[1.08] max-w-3xl [text-wrap:balance]">
            {selectedCourse.name}
          </h1>

          <p className="text-[15px] sm:text-base text-slate-600 dark:text-zinc-400 max-w-2xl leading-[1.68] whitespace-pre-wrap break-words">
            {selectedCourse.description ||
              'A structured program with live interactive sessions, practical assignments, assessments, and direct mentor guidance.'}
          </p>
        </div>
      </section>

      {/* Main Two-Column Reading & Enrollment Layout */}
      <main className="max-w-6xl mx-auto px-5 sm:px-8 py-10 sm:py-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-14 items-start">
          {/* LEFT COLUMN: Open Editorial Ledger & Syllabus */}
          <div className="lg:col-span-8 space-y-14">
            {/* Course Details Ledger (no outer box, hairline rules only) */}
            <section aria-labelledby="course-details-heading">
              <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1 pb-4 border-b border-slate-900/15 dark:border-white/15">
                <h2
                  id="course-details-heading"
                  className="font-serif text-2xl sm:text-[26px] font-bold text-slate-950 dark:text-white tracking-tight"
                >
                  Course details
                </h2>
                <p className="text-xs text-slate-500 dark:text-zinc-400">
                  Fees, schedule, and admission requirements
                </p>
              </div>

              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-10">
                {detailItems.map((item) => (
                  <div
                    key={item.label}
                    className="py-5 border-b border-slate-200/80 dark:border-white/10 space-y-1"
                  >
                    <dt className="text-xs font-medium text-slate-500 dark:text-zinc-400">
                      {item.label}
                    </dt>
                    <dd className="text-base font-semibold text-slate-950 dark:text-white leading-snug tabular-nums">
                      {item.value}
                    </dd>
                    <p className="text-[13px] text-slate-500 dark:text-zinc-400 leading-relaxed pt-0.5">
                      {item.note}
                    </p>
                  </div>
                ))}
              </dl>
            </section>

            {/* Curriculum & Syllabus Accordion */}
            <section aria-labelledby="syllabus-heading">
              <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1 pb-4 border-b border-slate-900/15 dark:border-white/15">
                <h2
                  id="syllabus-heading"
                  className="font-serif text-2xl sm:text-[26px] font-bold text-slate-950 dark:text-white tracking-tight"
                >
                  Course syllabus
                </h2>
                <p className="text-xs text-slate-500 dark:text-zinc-400 tabular-nums">
                  {roadmapData.length} {roadmapData.length === 1 ? 'module' : 'modules'} · {durationLabel}
                </p>
              </div>

              <div className="divide-y divide-slate-200/80 dark:divide-white/10 border-b border-slate-200/80 dark:border-white/10">
                {roadmapData.map((step: any, idx: number) => {
                  const unitLabel = isWeeks ? 'Week' : 'Month';
                  const stepNum = step.month ?? idx + 1;
                  const cleanTitle = (step.title || '')
                    .replace(/^(Month|Week)\s*\d+\s*[:\-]\s*/i, '')
                    .trim();
                  const isOpen = expandedSyllabusIdx === idx;
                  const indexLabel = String(stepNum).padStart(2, '0');

                  return (
                    <div key={`${stepNum}-${idx}`}>
                      <button
                        type="button"
                        onClick={() => setExpandedSyllabusIdx(isOpen ? null : idx)}
                        aria-expanded={isOpen}
                        className="w-full py-5 flex items-baseline justify-between gap-4 text-left group cursor-pointer"
                      >
                        <div className="flex items-baseline gap-4 min-w-0">
                          <span className="font-mono text-xs text-slate-400 dark:text-zinc-500 tabular-nums shrink-0 w-6">
                            {indexLabel}
                          </span>
                          <div className="min-w-0">
                            <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 block">
                              {unitLabel} {stepNum}
                            </span>
                            <h3 className="text-[15px] sm:text-base font-semibold text-slate-900 dark:text-white group-hover:text-[#5D1E21] dark:group-hover:text-rose-200 transition-colors leading-snug mt-0.5">
                              {cleanTitle}
                            </h3>
                          </div>
                        </div>

                        {isOpen ? (
                          <ChevronUp className="w-4 h-4 text-slate-500 dark:text-zinc-400 shrink-0 self-center" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-slate-400 dark:text-zinc-500 shrink-0 self-center group-hover:text-slate-700 dark:group-hover:text-zinc-300 transition-colors" />
                        )}
                      </button>

                      {isOpen && (
                        <div className="pl-10 pr-4 pb-6 space-y-3">
                          <p className="text-sm text-slate-600 dark:text-zinc-300 leading-relaxed max-w-2xl whitespace-pre-wrap break-words">
                            {step.desc || step.description}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-zinc-400">
                            Live class &amp; notes · Practical assignment · Assessment
                          </p>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          </div>

          {/* RIGHT COLUMN: Single Quiet Prospectus & Enrollment Card */}
          <aside className="lg:col-span-4">
            <div className="sticky top-20 bg-[#FAF9F6] dark:bg-[#131316] border border-slate-200/90 dark:border-white/10 rounded-lg p-6 sm:p-7 space-y-6">
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-[#5D1E21] dark:text-rose-300">
                  {statusHeadline}
                </p>
                <h2 className="font-serif text-2xl font-bold text-slate-950 dark:text-white tracking-tight">
                  Enrollment
                </h2>
                <p className="text-[13px] text-slate-600 dark:text-zinc-400 leading-relaxed">
                  Review your fee schedule and apply for this batch.
                </p>
              </div>

              {/* Primary Fee Figure (no nested card, no fake strikethrough price) */}
              <div className="pt-5 pb-5 border-t border-b border-slate-200/90 dark:border-white/10 space-y-2">
                <p className="text-xs font-medium text-slate-500 dark:text-zinc-400">
                  {isMonthly ? 'Monthly tuition fee' : 'Total course fee'}
                </p>
                <div className="flex items-baseline gap-1.5 tabular-nums">
                  <span className="font-serif text-4xl font-bold text-slate-950 dark:text-white tracking-tight">
                    ₹{courseFeeAmt.toLocaleString('en-IN')}
                  </span>
                  {isMonthly && (
                    <span className="text-sm font-medium text-slate-500 dark:text-zinc-400">
                      / month
                    </span>
                  )}
                </div>
                <p className="text-[12.5px] text-slate-600 dark:text-zinc-400 leading-relaxed">
                  {isMonthly
                    ? hasAdmissionFee
                      ? `Pay ₹${admissionFeeAmt.toLocaleString('en-IN')} once at admission to unlock month 1, then ₹${courseFeeAmt.toLocaleString('en-IN')}/month starting next month.`
                      : 'No admission fee. Billed monthly as you study.'
                    : hasAdmissionFee
                      ? `Separate one-time admission fee of ₹${admissionFeeAmt.toLocaleString('en-IN')} is paid first when joining.`
                      : 'Includes live classes, assignments, assessments, and certificate.'}
                </p>
              </div>

              {/* Essential Decision Summary (concise, no full duplication) */}
              <dl className="space-y-3 text-[13px]">
                <div className="flex items-baseline justify-between gap-4">
                  <dt className="text-slate-500 dark:text-zinc-400">Admission fee</dt>
                  <dd className="font-semibold text-slate-900 dark:text-white tabular-nums text-right">
                    {hasAdmissionFee
                      ? `₹${admissionFeeAmt.toLocaleString('en-IN')} (one-time)`
                      : 'Free'}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-4">
                  <dt className="text-slate-500 dark:text-zinc-400">Payment plan</dt>
                  <dd className="font-semibold text-slate-900 dark:text-white text-right">
                    {isMonthly ? 'Monthly' : 'One-time'}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-4">
                  <dt className="text-slate-500 dark:text-zinc-400">Apply by</dt>
                  <dd className="font-semibold text-slate-900 dark:text-white tabular-nums text-right">
                    {selectedCourse.admissionLastDate
                      ? formatDisplayDate(selectedCourse.admissionLastDate)
                      : 'Open'}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-4">
                  <dt className="text-slate-500 dark:text-zinc-400">Entrance exam</dt>
                  <dd className="font-semibold text-slate-900 dark:text-white text-right">
                    {requiresExam ? 'Required' : 'Not required'}
                  </dd>
                </div>
              </dl>

              {prereqMeta.hasPrerequisites && (
                <div className="pt-4 border-t border-slate-200/80 dark:border-white/10 space-y-1">
                  <p className="text-xs font-semibold text-slate-800 dark:text-zinc-200">
                    {prereqMeta.isAdvanced ? 'Prerequisites for this advanced course' : 'Prerequisites'}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-zinc-400 leading-relaxed">
                    {prereqParts.length > 0
                      ? prereqParts.join(' · ')
                      : 'Prior foundational course or qualification verification required at registration.'}
                  </p>
                  {prereqMeta.prerequisiteNotes && (
                    <p className="text-xs text-slate-500 dark:text-zinc-400 italic leading-relaxed">
                      {prereqMeta.prerequisiteNotes}
                    </p>
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={() => onEnroll(selectedCourse)}
                className="w-full py-3.5 px-5 bg-[#5D1E21] hover:bg-[#491619] dark:bg-[#F5F2EC] dark:hover:bg-white text-white dark:text-slate-900 rounded-md font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>Apply for admission</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed pt-1">
                Need help with fees or scholarships? Email{' '}
                <a
                  href="mailto:admin@learnora.in"
                  className="text-slate-800 dark:text-zinc-200 underline decoration-slate-300 dark:decoration-zinc-600 underline-offset-2 hover:decoration-slate-900 dark:hover:decoration-white transition-colors"
                >
                  admin@learnora.in
                </a>
                .
              </p>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}
