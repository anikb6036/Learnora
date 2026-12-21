import React, { useMemo, useRef, useState } from 'react';

interface CookiePolicyProps {
  onBack: () => void;
}

const TOC_ITEMS = [
  { id: 'intro', label: '1. Introduction' },
  { id: 'what', label: '2. What Are Cookies?' },
  { id: 'types', label: '3. Types of Cookies We Use' },
  { id: 'manage', label: '4. Managing Cookies' },
  { id: 'contact', label: '5. Contact Information' },
] as const;

type SectionId = (typeof TOC_ITEMS)[number]['id'];

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export default function CookiePolicy({ onBack }: CookiePolicyProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);

  const sectionRefs: Record<SectionId, React.RefObject<HTMLElement | null>> = {
    intro: useRef<HTMLElement>(null),
    what: useRef<HTMLElement>(null),
    types: useRef<HTMLElement>(null),
    manage: useRef<HTMLElement>(null),
    contact: useRef<HTMLElement>(null),
  };

  const scrollToSection = (sectionId: SectionId) => {
    const target = sectionRefs[sectionId].current;
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const trimmedQuery = searchQuery.trim();
  const lowerQuery = trimmedQuery.toLowerCase();

  const highlight = useMemo(() => {
    if (!trimmedQuery) {
      return (text: string): React.ReactNode => text;
    }
    const splitRegex = new RegExp(`(${escapeRegex(trimmedQuery)})`, 'gi');
    return (text: string): React.ReactNode => {
      const parts = text.split(splitRegex);
      return parts.map((part, idx) =>
        part.toLowerCase() === lowerQuery ? (
          <mark
            key={idx}
            className="bg-[#FFF2A8] text-[#111111] px-0.5 border-b border-[#B89B2D]"
          >
            {part}
          </mark>
        ) : (
          part
        )
      );
    };
  }, [trimmedQuery, lowerQuery]);

  const handleCopyLink = async () => {
    const url =
      typeof window !== 'undefined'
        ? window.location.href
        : 'https://learnora.in/cookies';
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Clipboard may be restricted in some browsers; fail quietly.
    }
  };

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div
      id="cookie-policy-view"
      className="min-h-screen bg-[#ECEAE4] text-[#1F2429] flex flex-col font-[Arial,Helvetica,sans-serif]"
    >
      {/* Classic Institutional Top Banner */}
      <header className="bg-[#1B365D] text-white border-b-4 border-[#9A7B2C] print:bg-white print:text-[#1B365D] print:border-b-2 print:border-[#1B365D]">
        <div className="max-w-[960px] mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <button
              type="button"
              onClick={onBack}
              className="text-left focus:outline-none focus-visible:underline cursor-pointer group"
              aria-label="Learnora Academic Institute Home"
            >
              <span className="block font-[Georgia,'Times_New_Roman',serif] text-2xl sm:text-[26px] font-bold tracking-normal leading-tight text-white print:text-[#1B365D] group-hover:underline">
                Learnora Academic Institute
              </span>
              <span className="block text-[12px] text-[#DCE4EE] print:text-[#444444] mt-0.5">
                Office of Administration &amp; Data Protection &middot; Thakurnagar
              </span>
            </button>
          </div>

          <nav className="flex items-center gap-4 text-[13px] shrink-0 print:hidden">
            <button
              type="button"
              onClick={onBack}
              className="text-[#F3E9C9] underline underline-offset-2 hover:text-white cursor-pointer whitespace-nowrap"
            >
              &larr; Return to Home Page
            </button>
          </nav>
        </div>
      </header>

      {/* Main White Document Sheet */}
      <main className="flex-1 w-full max-w-[960px] mx-auto my-6 sm:my-8 px-4 sm:px-0 print:my-0 print:px-0">
        <div className="bg-white border border-[#C5C2B8] shadow-[0_1px_3px_rgba(0,0,0,0.08)] print:border-0 print:shadow-none">
          {/* Breadcrumb Bar */}
          <div className="bg-[#F6F5F1] border-b border-[#D8D5CC] px-5 sm:px-8 py-2.5 text-[12px] text-[#555555] print:hidden">
            <button
              type="button"
              onClick={onBack}
              className="text-[#1B365D] underline hover:text-[#0F213B] cursor-pointer"
            >
              Home
            </button>
            <span className="mx-2 text-[#888888]">&rsaquo;</span>
            <span>Institute Policies</span>
            <span className="mx-2 text-[#888888]">&rsaquo;</span>
            <span className="text-[#222222] font-semibold">Cookie Policy</span>
          </div>

          <div className="px-5 sm:px-8 py-7 sm:py-9 space-y-7">
            {/* Page Heading */}
            <div className="border-b-2 border-[#1B365D] pb-4">
              <h1 className="font-[Georgia,'Times_New_Roman',serif] text-[26px] sm:text-[32px] font-bold text-[#1B365D] leading-snug">
                Cookie Policy
              </h1>
              <p className="text-[14px] text-[#333333] mt-2 leading-relaxed max-w-[720px]">
                This policy explains how Learnora Academic Institute uses cookies and similar browser storage when you visit our website, what they are used for, and how you can manage or disable them.
              </p>

              {/* Plain Metadata & Document Actions Line */}
              <div className="mt-4 pt-3 border-t border-[#E0DDD5] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[12px] text-[#555555]">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span>
                    <strong className="text-[#222222]">Last Updated:</strong> July 16, 2026
                  </span>
                  <span aria-hidden="true">&middot;</span>
                  <span>
                    <strong className="text-[#222222]">Version:</strong>{' '}
                    <span className="tabular-nums">1.0</span>
                  </span>
                  <span aria-hidden="true">&middot;</span>
                  <span>
                    <strong className="text-[#222222]">Ref:</strong>{' '}
                    <span className="font-[Courier_New,Courier,monospace] tabular-nums">LRN-COOKIE-01</span>
                  </span>
                </div>

                <div className="flex items-center gap-x-3 shrink-0 print:hidden">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="text-[#1B365D] underline hover:text-[#0F213B] cursor-pointer whitespace-nowrap"
                  >
                    Print This Page
                  </button>
                  <span aria-hidden="true" className="text-[#AAAAAA]">|</span>
                  <button
                    type="button"
                    onClick={handleCopyLink}
                    className="text-[#1B365D] underline hover:text-[#0F213B] cursor-pointer whitespace-nowrap"
                  >
                    {copiedLink ? 'Link Copied' : 'Copy Page Link'}
                  </button>
                </div>
              </div>
            </div>

            {/* Contents & Quick Summary Row */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-5 print:hidden">
              <nav
                aria-label="Table of Contents"
                className="md:col-span-6 bg-[#F8F7F4] border border-[#C8C5BC]"
              >
                <div className="bg-[#E9E6DE] border-b border-[#C8C5BC] px-4 py-2 text-[13px] font-bold text-[#1F2429]">
                  Contents
                </div>
                <ol className="px-4 py-3 space-y-1.5 text-[13px] list-none">
                  {TOC_ITEMS.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => scrollToSection(item.id)}
                        className="text-[#1B365D] underline hover:text-[#0F213B] cursor-pointer text-left"
                      >
                        {item.label}
                      </button>
                    </li>
                  ))}
                </ol>
              </nav>

              <aside className="md:col-span-6 bg-[#F8F7F4] border border-[#C8C5BC] flex flex-col">
                <div className="bg-[#E9E6DE] border-b border-[#C8C5BC] px-4 py-2 text-[13px] font-bold text-[#1F2429]">
                  Summary of Cookie Use
                </div>
                <ul className="px-5 py-3 space-y-2 text-[13px] text-[#333333] leading-relaxed list-disc list-outside ml-3">
                  <li>
                    <strong>Core functionality:</strong> Essential cookies keep sign-in sessions and secure portal pages working properly.
                  </li>
                  <li>
                    <strong>Preferences &amp; performance:</strong> Optional cookies remember settings and help improve page speed and reliability.
                  </li>
                  <li>
                    <strong>Browser control:</strong> You may block or clear cookies anytime through your web browser settings.
                  </li>
                </ul>
              </aside>
            </div>

            {/* Classic Squared Search Utility */}
            <div className="bg-[#F6F5F1] border border-[#D4D1C7] px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-2.5 print:hidden">
              <label
                htmlFor="cookie-search-input"
                className="text-[13px] font-bold text-[#222222] whitespace-nowrap shrink-0"
              >
                Find in Policy:
              </label>
              <div className="flex flex-1 gap-2 min-w-0">
                <input
                  id="cookie-search-input"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Type a word (e.g. essential, browser, third-party)"
                  className="flex-1 min-w-0 px-3 py-1.5 text-[13px] bg-white border border-[#8E8C84] text-[#111111] placeholder:text-[#777777] rounded-none focus:outline-none focus:border-[#1B365D] focus:ring-1 focus:ring-[#1B365D]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="px-3 py-1.5 text-[13px] bg-white border border-[#8E8C84] text-[#333333] hover:bg-[#EFECE6] rounded-none cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            {/* Main Cookie Policy Prose */}
            <article className="space-y-8 text-[14px] text-[#262A2E] leading-[1.7] max-w-[760px]">
              {/* Section 1 */}
              <section
                id="intro"
                ref={sectionRefs.intro}
                className="scroll-mt-6 space-y-3"
              >
                <h2 className="font-[Georgia,'Times_New_Roman',serif] text-[20px] font-bold text-[#1B365D] border-b border-[#D8D5CC] pb-1.5">
                  1. Introduction
                </h2>
                <p>
                  {highlight(
                    'Learnora Academic Institute aims to be clear and straightforward about how our website stores and reads data in your browser. This Cookie Policy outlines when and why cookies are used across our learning portal and public pages.'
                  )}
                </p>
                <p>
                  {highlight(
                    'By continuing to browse or use our online services, you acknowledge the use of cookies and similar browser storage technologies for the purposes described below.'
                  )}
                </p>
              </section>

              {/* Section 2 */}
              <section
                id="what"
                ref={sectionRefs.what}
                className="scroll-mt-6 space-y-3"
              >
                <h2 className="font-[Georgia,'Times_New_Roman',serif] text-[20px] font-bold text-[#1B365D] border-b border-[#D8D5CC] pb-1.5">
                  2. What Are Cookies?
                </h2>
                <p>
                  {highlight(
                    'Cookies are small text files saved on your computer, tablet, or mobile phone when you visit a website. They help websites function reliably, remember basic preferences, and provide general usage information.'
                  )}
                </p>
                <p>
                  {highlight(
                    'Cookies set directly by Learnora Academic Institute are known as "first-party cookies." Cookies set by external service providers are known as "third-party cookies" and support outside features embedded on the site, such as sign-in authentication or analytics.'
                  )}
                </p>
              </section>

              {/* Section 3 */}
              <section
                id="types"
                ref={sectionRefs.types}
                className="scroll-mt-6 space-y-3"
              >
                <h2 className="font-[Georgia,'Times_New_Roman',serif] text-[20px] font-bold text-[#1B365D] border-b border-[#D8D5CC] pb-1.5">
                  3. Types of Cookies We Use
                </h2>
                <p>
                  {highlight(
                    'The table below lists the categories of cookies that may be stored when you use learnora.in:'
                  )}
                </p>

                <div className="overflow-x-auto border border-[#B8B4A8] mt-2">
                  <table className="w-full border-collapse text-[13px]">
                    <thead>
                      <tr className="bg-[#E9E6DE] border-b border-[#B8B4A8]">
                        <th className="w-[34%] sm:w-[220px] text-left font-bold text-[#1F2429] px-4 py-2 border-r border-[#C8C5BC]">
                          Category
                        </th>
                        <th className="text-left font-bold text-[#1F2429] px-4 py-2">
                          Purpose &amp; Function
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="border-b border-[#D8D5CC] bg-white">
                        <th className="text-left font-bold text-[#222222] px-4 py-2.5 border-r border-[#D8D5CC] align-top">
                          Essential Cookies
                        </th>
                        <td className="px-4 py-2.5 text-[#262A2E]">
                          {highlight(
                            'Strictly required to operate core site features such as secure sign-in sessions and protected student or staff areas. The website cannot function properly without them.'
                          )}
                        </td>
                      </tr>
                      <tr className="border-b border-[#D8D5CC] bg-[#F8F7F4]">
                        <th className="text-left font-bold text-[#222222] px-4 py-2.5 border-r border-[#D8D5CC] align-top">
                          Performance &amp; Functionality Cookies
                        </th>
                        <td className="px-4 py-2.5 text-[#262A2E]">
                          {highlight(
                            'Support convenience features and smoother page operation. These are not strictly required, though disabling them may make certain portal preferences unavailable.'
                          )}
                        </td>
                      </tr>
                      <tr className="bg-white">
                        <th className="text-left font-bold text-[#222222] px-4 py-2.5 border-r border-[#D8D5CC] align-top">
                          Analytics &amp; Customization Cookies
                        </th>
                        <td className="px-4 py-2.5 text-[#262A2E]">
                          {highlight(
                            'Gather summary information to help us understand how visitors navigate the website, evaluate outreach efforts, and improve page usability.'
                          )}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Section 4 */}
              <section
                id="manage"
                ref={sectionRefs.manage}
                className="scroll-mt-6 space-y-3"
              >
                <h2 className="font-[Georgia,'Times_New_Roman',serif] text-[20px] font-bold text-[#1B365D] border-b border-[#D8D5CC] pb-1.5">
                  4. Managing Cookies
                </h2>
                <p>
                  {highlight(
                    'You have the right to accept or decline non-essential cookies. Where a cookie preference dialog is offered, you may use it to choose which categories you allow.'
                  )}
                </p>
                <p>
                  {highlight(
                    'You may also adjust your web browser settings at any time to block, alert on, or delete stored cookies. Please note that if you disable essential cookies, some sections of the website—such as signing in to your portal account—may not work as expected.'
                  )}
                </p>
                <div className="bg-[#F8F7F4] border border-[#C8C5BC] px-4 py-3 text-[13px] text-[#2B2F33] leading-relaxed">
                  <strong className="text-[#1F2429] block mb-1">
                    Note for Shared Computers
                  </strong>
                  {highlight(
                    'If you access Learnora from a shared or public computer, we recommend signing out of the portal and clearing browser cookies before closing the window.'
                  )}
                </div>
              </section>

              {/* Section 5 */}
              <section
                id="contact"
                ref={sectionRefs.contact}
                className="scroll-mt-6 space-y-3"
              >
                <h2 className="font-[Georgia,'Times_New_Roman',serif] text-[20px] font-bold text-[#1B365D] border-b border-[#D8D5CC] pb-1.5">
                  5. Contact Information
                </h2>
                <p>
                  {highlight(
                    'If you have questions about how cookies or similar technologies are used on this website, please reach out to our Privacy Team:'
                  )}
                </p>

                <div className="overflow-x-auto border border-[#B8B4A8] mt-2">
                  <table className="w-full border-collapse text-[13px]">
                    <tbody>
                      <tr className="border-b border-[#D8D5CC] bg-[#F8F7F4]">
                        <th className="w-[38%] sm:w-[220px] text-left font-bold text-[#222222] px-4 py-2.5 border-r border-[#D8D5CC] align-top">
                          Department
                        </th>
                        <td className="px-4 py-2.5 text-[#262A2E]">
                          Privacy Team
                        </td>
                      </tr>
                      <tr className="border-b border-[#D8D5CC] bg-white">
                        <th className="text-left font-bold text-[#222222] px-4 py-2.5 border-r border-[#D8D5CC] align-top">
                          Email Address
                        </th>
                        <td className="px-4 py-2.5">
                          <a
                            href="mailto:privacy@learnora.in"
                            className="text-[#1B365D] underline hover:text-[#0F213B]"
                          >
                            privacy@learnora.in
                          </a>
                        </td>
                      </tr>
                      <tr className="bg-[#F8F7F4]">
                        <th className="text-left font-bold text-[#222222] px-4 py-2.5 border-r border-[#D8D5CC] align-top">
                          Office Hours
                        </th>
                        <td className="px-4 py-2.5 text-[#262A2E]">
                          Monday &ndash; Friday, 9:00 AM &ndash; 5:00 PM EST
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <div className="pt-4 print:hidden">
                  <button
                    type="button"
                    onClick={scrollToTop}
                    className="text-[12px] text-[#1B365D] underline hover:text-[#0F213B] cursor-pointer"
                  >
                    &uarr; Back to top of page
                  </button>
                </div>
              </section>
            </article>
          </div>
        </div>
      </main>

      {/* Classic Footer */}
      <footer className="bg-[#DFDCD4] border-t border-[#C5C2B8] text-[12px] text-[#444444] mt-6 print:bg-white print:border-t print:border-[#CCCCCC]">
        <div className="max-w-[960px] mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            &copy; {new Date().getFullYear()} Learnora Academic Institute &middot; Thakurnagar. All rights reserved.
          </div>
          <div className="flex items-center gap-3 print:hidden">
            <button
              type="button"
              onClick={onBack}
              className="text-[#1B365D] underline hover:text-[#0F213B] cursor-pointer"
            >
              Main Portal
            </button>
            <span aria-hidden="true">|</span>
            <a
              href="mailto:privacy@learnora.in"
              className="text-[#1B365D] underline hover:text-[#0F213B]"
            >
              Email Privacy Team
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
