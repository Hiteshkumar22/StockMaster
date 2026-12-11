import { useCallback, useState } from 'react';

export function useConfirm() {
  const [confirmState, setConfirmState] = useState(null);

  const confirm = useCallback(
    ({
      title = 'Confirm Action',
      message = 'Are you sure you want to continue?',
      confirmLabel = 'Confirm',
      tone = 'danger',
    }) =>
      new Promise((resolve) => {
        setConfirmState({
          title,
          message,
          confirmLabel,
          tone,
          resolve,
        });
      }),
    []
  );

  const handleClose = useCallback(
    (result) => {
      if (confirmState?.resolve) {
        confirmState.resolve(result);
      }
      setConfirmState(null);
    },
    [confirmState]
  );

  return { confirmState, confirm, handleClose };
}
