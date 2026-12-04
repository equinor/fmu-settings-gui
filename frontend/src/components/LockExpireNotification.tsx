import { Dialog } from "@equinor/eds-core-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";

import {
  projectGetLockStatusOptions,
  projectGetLockStatusQueryKey,
  projectPostLockRefreshMutation,
} from "#client/@tanstack/react-query.gen";
import { GeneralButton } from "#components/form/button";
import { projectLockExpireNotificationThreshold } from "#config";
import {
  useAcquireProjectLock,
  useProject,
  useReleaseProjectLock,
} from "#services/project";
import { GenericDialog, PageText } from "#styles/common";

export function LockExpireNotification() {
  const project = useProject();

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const isCheckingThreshold = useRef(false);
  const [timeUntilExpire, setTimeUntilExpire] = useState<number>(
    Number.POSITIVE_INFINITY,
  );

  const lockInfo = project.lockStatus?.lock_info;
  const isLockAcquired = project.lockStatus?.is_lock_acquired;
  const isExpired = !isLockAcquired;
  const isLockedByOther = isExpired && !!lockInfo;

  const queryClient = useQueryClient();

  const lockRefreshMutation = useMutation({
    ...projectPostLockRefreshMutation(),
    onSuccess: () => {
      setTimeUntilExpire(Number.POSITIVE_INFINITY);
      void queryClient.invalidateQueries({
        queryKey: projectGetLockStatusQueryKey(),
      });
      setIsDialogOpen(false);
    },
    meta: {
      errorPrefix: "Error refreshing the lock",
    },
  });

  const lockAcquireMutation = useAcquireProjectLock();

  const lockReleaseMutation = useReleaseProjectLock();

  useEffect(() => {
    let ignore = false;

    if (!isLockAcquired || !lockInfo) {
      void Promise.resolve().then(() => {
        if (!ignore) {
          setTimeUntilExpire(Number.POSITIVE_INFINITY);
        }
      });

      return () => {
        ignore = true;
      };
    }

    const initialTimeLeft = Math.max(
      0,
      Math.ceil(lockInfo.expires_at - Date.now() / 1000),
    );

    void Promise.resolve().then(() => {
      if (!ignore) {
        setTimeUntilExpire(initialTimeLeft);
      }
    });

    const interval = setInterval(() => {
      setTimeUntilExpire((currentTimeLeft) => {
        if (!Number.isFinite(currentTimeLeft) || currentTimeLeft <= 0) {
          return currentTimeLeft;
        }

        return currentTimeLeft - 1;
      });
    }, 1000);

    return () => {
      ignore = true;
      clearInterval(interval);
    };
  }, [isLockAcquired, lockInfo]);

  useEffect(() => {
    if (timeUntilExpire === 0) {
      void queryClient.invalidateQueries({
        queryKey: projectGetLockStatusQueryKey(),
      });
    } else if (
      isLockAcquired &&
      isDialogOpen &&
      timeUntilExpire > projectLockExpireNotificationThreshold
    ) {
      void Promise.resolve().then(() => {
        setIsDialogOpen(false);
      });
    } else if (
      isLockAcquired &&
      !isDialogOpen &&
      timeUntilExpire <= projectLockExpireNotificationThreshold
    ) {
      if (isCheckingThreshold.current) {
        return;
      }

      isCheckingThreshold.current = true;

      void queryClient
        .query({
          ...projectGetLockStatusOptions(),
          staleTime: 0,
        })
        .then((freshLockStatus) => {
          const freshLockInfo = freshLockStatus.lock_info;
          const freshTimeUntilExpire =
            freshLockStatus.is_lock_acquired && freshLockInfo
              ? Math.max(
                  0,
                  Math.ceil(freshLockInfo.expires_at - Date.now() / 1000),
                )
              : Number.POSITIVE_INFINITY;

          setIsDialogOpen(
            freshTimeUntilExpire <= projectLockExpireNotificationThreshold,
          );
        })
        .finally(() => {
          isCheckingThreshold.current = false;
        });
    } else if (
      !isLockAcquired &&
      timeUntilExpire !== Number.POSITIVE_INFINITY
    ) {
      void Promise.resolve().then(() => {
        setTimeUntilExpire(Number.POSITIVE_INFINITY);
      });
    }
  }, [isDialogOpen, isLockAcquired, timeUntilExpire, queryClient]);

  const onLockRefresh = () => {
    lockRefreshMutation.mutate({});
  };

  const onLockAcquire = () => {
    lockAcquireMutation.mutate(
      {},
      {
        onSettled: () => {
          setIsDialogOpen(false);
        },
      },
    );
  };

  const onLockRelease = () => {
    lockReleaseMutation.mutate(
      {},
      {
        onSuccess: () => {
          setTimeUntilExpire(Number.POSITIVE_INFINITY);
          setIsDialogOpen(false);
        },
      },
    );
  };

  return (
    <GenericDialog open={isDialogOpen} $width="35em">
      <Dialog.Header>
        {isExpired ? "Lock expired" : "Lock about to expire"}
      </Dialog.Header>

      <Dialog.Content>
        {isExpired ? (
          isLockedByOther ? (
            <PageText $marginBottom="0">
              Your lock has expired. The project is now read-only because{" "}
              <b>{lockInfo.user}</b> has it open for editing elsewhere.
            </PageText>
          ) : (
            <>
              <PageText>
                Your lock has expired. The project is now read-only.
              </PageText>

              <PageText $marginBottom="0">
                Do you want to enable editing again?
              </PageText>
            </>
          )
        ) : (
          <>
            <PageText>
              Your editing access will expire in <b>{timeUntilExpire}</b>{" "}
              seconds, and the project will then become read-only.
            </PageText>

            <PageText $marginBottom="0">
              Do you want to continue editing the project?
            </PageText>
          </>
        )}
      </Dialog.Content>

      <Dialog.Actions>
        {isExpired ? (
          <>
            {!isLockedByOther && (
              <GeneralButton
                label="Enable editing"
                isPending={lockAcquireMutation.isPending}
                disabled={lockAcquireMutation.isPending}
                onClick={onLockAcquire}
              />
            )}
            <GeneralButton
              label="Close"
              variant={isLockedByOther ? undefined : "outlined"}
              onClick={() => {
                setIsDialogOpen(false);
              }}
            />
          </>
        ) : (
          <>
            <GeneralButton label="Continue editing" onClick={onLockRefresh} />
            <GeneralButton
              label="Set to read-only"
              variant="outlined"
              isPending={lockReleaseMutation.isPending}
              disabled={lockReleaseMutation.isPending}
              onClick={onLockRelease}
            />
          </>
        )}
      </Dialog.Actions>
    </GenericDialog>
  );
}
