/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Download, Monitor, Share, Smartphone, X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { MODAL_BACKDROP_MOTION, MODAL_SPRING_MOTION } from '../utils/modalMotion';

interface PWAInstallButtonProps {
  compact?: boolean;
  className?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false, className = '' }) => {
  const { isInstallable, isInstalled, isIOS, isAndroid, isInIframe, install } = usePWAInstall();
  const [showInstallGuide, setShowInstallGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) {
        return;
      }
      return;
    }
    setShowInstallGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        title="Install Learnora App"
        aria-label="Install Learnora App"
        className={`inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/5 hover:bg-slate-50 dark:hover:bg-white/10 text-slate-800 dark:text-white font-semibold text-xs transition shadow-xs cursor-pointer ${
          compact ? 'p-2.5' : 'px-3.5 py-2'
        } ${className}`}
      >
        {isIOS ? (
          <Smartphone className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
        ) : (
          <Download className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
        )}
        {!compact && <span>Install App</span>}
      </button>

      <AnimatePresence>
        {showInstallGuide && (
          <motion.div
            key="pwa-install-guide-modal"
            {...MODAL_BACKDROP_MOTION}
            className="fixed inset-0 z-[130] flex items-center justify-center bg-black/55 backdrop-blur-xs p-4"
            onClick={() => setShowInstallGuide(false)}
          >
            <motion.div
              {...MODAL_SPRING_MOTION}
              className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#0B0C10] border border-slate-200 dark:border-white/10 p-6 shadow-2xl space-y-4 text-left"
              onClick={(e) => e.stopPropagation()}
            >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-500/15 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
                  {isIOS || isAndroid ? <Smartphone className="w-4 h-4" /> : <Monitor className="w-4 h-4" />}
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white leading-tight">
                    Install Learnora App
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Add Learnora to your device for quick access
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowInstallGuide(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                aria-label="Close install instructions"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <div className="text-xs text-slate-600 dark:text-gray-300 leading-relaxed space-y-2 bg-slate-50 dark:bg-white/[0.04] rounded-xl p-3.5 border border-slate-200/70 dark:border-white/10">
                <p className="flex items-center gap-1.5">
                  <span>1. Tap the</span>
                  <Share className="w-3.5 h-3.5 text-blue-600 inline shrink-0" />
                  <strong>Share</strong>
                  <span>button in Safari&apos;s toolbar.</span>
                </p>
                <p>2. Scroll down and tap <strong>Add to Home Screen</strong>.</p>
                <p>3. Tap <strong>Add</strong> to launch Learnora as an app.</p>
              </div>
            ) : isAndroid ? (
              <div className="text-xs text-slate-600 dark:text-gray-300 leading-relaxed space-y-2 bg-slate-50 dark:bg-white/[0.04] rounded-xl p-3.5 border border-slate-200/70 dark:border-white/10">
                <p>1. Open your browser menu (<strong>⋮</strong>) at the top right.</p>
                <p>2. Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.</p>
                <p>3. Confirm <strong>Install</strong> to add Learnora to your home screen.</p>
              </div>
            ) : (
              <div className="text-xs text-slate-600 dark:text-gray-300 leading-relaxed space-y-2 bg-slate-50 dark:bg-white/[0.04] rounded-xl p-3.5 border border-slate-200/70 dark:border-white/10">
                <p>1. Click the <strong>Install Learnora</strong> icon in your browser&apos;s address bar, or open the browser menu (<strong>⋮</strong>).</p>
                <p>2. Choose <strong>Install Learnora</strong> (or <strong>Save and share → Install page as app</strong>).</p>
                {isInIframe && (
                  <p className="text-[11px] text-amber-600 dark:text-amber-400 pt-1">
                    Note: Embedded previews disable one-click browser prompts—open the app URL directly in a browser tab to install.
                  </p>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowInstallGuide(false)}
              className="w-full rounded-xl bg-slate-900 hover:bg-black dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200 py-2.5 text-xs font-bold text-white transition cursor-pointer"
            >
              Got It
            </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};
