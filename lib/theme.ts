'use client';

import { useEffect } from 'react';

export function useThemeMode(): void {
  useEffect(() => {
    document.documentElement.classList.add('dark');
  }, []);
}
