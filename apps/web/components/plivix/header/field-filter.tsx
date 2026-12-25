/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Menu, MenuContent, MenuItem, MenuTrigger } from "@makeplane/propel/components/menu";
import { FilterOutline } from "@makeplane/propel/icons";
import type { TField } from "@/services/plivix.service";
import { useSpaceExtras } from "../use-extras";
import { ToolbarChip } from "./toolbar-chip";

type TChoice = { key: string; label: string; color?: string };

const choicesOf = ({ id, name, type, options }: TField): TChoice[] => {
  const filled = { key: `${id}:*`, label: type === "checkbox" ? `${name}: Yes` : `${name}: Filled in` };
  const empty = { key: `${id}:-`, label: type === "checkbox" ? `${name}: No` : `${name}: Empty` };
  if (type !== "dropdown") return [filled, empty];
  return [
    ...options.map((option) => ({
      key: `${id}:${option.id}`,
      label: `${name}: ${option.name}`,
      color: option.color,
    })),
    empty,
  ];
};

type Props = {
  workspaceSlug: string;
  projectId: string;
  value: string | null | undefined;
  onChange: (value: string | null) => void;
};

/** Shows only the tasks with a certain value in one of the space's own fields. */
export function FieldFilter({ workspaceSlug, projectId, value, onChange }: Props) {
  const { data } = useSpaceExtras(workspaceSlug, projectId);
  const choices = (data?.fields ?? []).flatMap(choicesOf);
  if (choices.length === 0) return null;
  const chosen = choices.find(({ key }) => key === value);
  return (
    <Menu>
      <MenuTrigger
        render={
          <ToolbarChip
            icon={<FilterOutline className="size-3.5" />}
            label={chosen?.label ?? "Custom fields"}
            isOn={!!chosen}
          />
        }
      />
      <MenuContent side="bottom" align="start">
        <MenuItem label="All tasks" selected={!chosen} onClick={() => onChange(null)} />
        {choices.map(({ key, label, color }) => (
          <MenuItem
            key={key}
            label={label}
            icon={color ? <span className="size-3 rounded-sm" style={{ backgroundColor: color }} /> : undefined}
            selected={key === value}
            onClick={() => onChange(key)}
          />
        ))}
      </MenuContent>
    </Menu>
  );
}
