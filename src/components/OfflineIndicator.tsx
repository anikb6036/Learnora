/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { WifiOff } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useOnlineStatus } from '../hooks/usePWAInstall';
import { TOAST_BOTTOM_SPRING_MOTION } from '../utils/modalMotion';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  return (
    <AnimatePresence>
      {!isOnline && (
        <motion.div
          key="offline-indicator"
          {...TOAST_BOTTOM_SPRING_MOTION}
          className="fixed bottom-4 left-4 z-[140] flex items-center gap-2 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-bold text-amber-950 shadow-lg border border-amber-400/50"
        >
          <WifiOff className="w-3.5 h-3.5 shrink-0" />
          <span>Offline Mode — Cached data is being used.</span>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
