import { Button, type ButtonProps } from "@/components/ui/button";

interface ActionButtonProps extends Omit<ButtonProps, "onClick"> {
  onAct: () => void;
}

/**
 * A step in the approval flow. The next step often appears in the same place, so the second click
 * of a double click is ignored: one gesture never approves and carries out.
 */
export function ActionButton({ onAct, ...props }: ActionButtonProps) {
  return (
    <Button
      {...props}
      onClick={(event) => {
        if (event.detail < 2) {
          onAct();
        }
      }}
    />
  );
}
