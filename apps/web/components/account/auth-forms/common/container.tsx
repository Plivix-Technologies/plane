/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

export function FormContainer({ children }: { children: React.ReactNode }) {
  return (
    <div className="mt-6 flex w-full flex-grow flex-col items-center justify-center py-6">
      <div className="relative flex w-full max-w-[27rem] flex-col gap-6 rounded-2xl bg-surface-1 px-6 py-8 shadow-raised-200 sm:px-9 sm:py-10">
        {children}
      </div>
    </div>
  );
}
