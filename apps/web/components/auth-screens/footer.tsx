/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { SOURCE_CODE_URL } from "@plane/constants";

/** Plane's licence (AGPL-3.0, section 13) asks us to offer the source of this changed version. */
export function AuthFooter() {
  return (
    <p className="text-center text-body-xs-regular text-tertiary">
      Based on Plane, open-source software under the AGPL-3.0 licence.{" "}
      <a href={SOURCE_CODE_URL} target="_blank" rel="noopener noreferrer" className="text-secondary underline">
        Source code
      </a>
    </p>
  );
}
