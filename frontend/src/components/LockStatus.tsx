import {
  Button,
  Icon,
  Popover,
  type PopoverProps,
  Table,
  Tooltip,
} from "@equinor/eds-core-react";
import { lock, lock_open } from "@equinor/eds-icons";
import { tokens } from "@equinor/eds-tokens";
import { useState } from "react";

import type { LockInfo, LockStatus } from "#client/types.gen";
import { GeneralButton } from "#components/form/button";
import {
  useAcquireProjectLock,
  useReleaseProjectLock,
} from "#services/project";
import { Banner, PageText } from "#styles/common";
import { displayDateTime, displayTimeUntil, useNow } from "#utils/datetime";
import { LockPopoverActions, LockStatusButton } from "./LockStatus.style";

function EnableEditingButton() {
  const { mutate, isPending } = useAcquireProjectLock();

  return (
    <GeneralButton
      label="Enable editing"
      isPending={isPending}
      disabled={isPending}
      onClick={() => {
        mutate({});
      }}
    />
  );
}

function LockInformation({ lock_info }: { lock_info: LockInfo }) {
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [anchorEl, setAnchorEl] = useState<HTMLButtonElement | null>(null);
  const openPopover = () => {
    setIsOpen(true);
  };
  const closePopover = () => {
    setIsOpen(false);
  };

  return (
    <>
      <Button
        variant="outlined"
        color="primary"
        ref={setAnchorEl}
        onClick={openPopover}
        aria-haspopup
        aria-expanded={isOpen}
      >
        Show lock information
      </Button>

      <LockInfoPopover
        anchorEl={anchorEl}
        open={isOpen}
        onClose={closePopover}
        placement="top"
        lockInfo={lock_info}
      />
    </>
  );
}

function LockInfoPopover({
  anchorEl,
  open,
  onClose,
  placement,
  lockInfo,
}: {
  anchorEl: HTMLElement | null;
  open: boolean;
  onClose: () => void;
  placement: NonNullable<PopoverProps["placement"]>;
  lockInfo: LockInfo;
}) {
  return (
    <Popover
      anchorEl={anchorEl}
      open={open}
      onClose={onClose}
      placement={placement}
      trapFocus
    >
      <Popover.Header>
        <Popover.Title>Lock information</Popover.Title>
      </Popover.Header>
      <Popover.Content>
        <LockInfoTable lock_info={lockInfo} />
      </Popover.Content>
    </Popover>
  );
}

function LockInfoTable({ lock_info }: { lock_info: LockInfo }) {
  const now = useNow();

  return (
    <Table>
      <Table.Body>
        <Table.Row>
          <Table.Cell>User</Table.Cell>
          <Table.Cell>{lock_info.user}</Table.Cell>
        </Table.Row>
        <Table.Row>
          <Table.Cell>Host</Table.Cell>
          <Table.Cell>{lock_info.hostname}</Table.Cell>
        </Table.Row>
        <Table.Row>
          <Table.Cell>Locked since</Table.Cell>
          <Table.Cell>
            {displayDateTime(new Date(lock_info.acquired_at * 1000))}
          </Table.Cell>
        </Table.Row>
        <Table.Row>
          <Table.Cell>Expires</Table.Cell>
          <Table.Cell>{displayTimeUntil(lock_info.expires_at, now)}</Table.Cell>
        </Table.Row>
      </Table.Body>
    </Table>
  );
}

export function LockIcon({ isReadOnly }: { isReadOnly: boolean }) {
  return (
    <Icon
      data={isReadOnly ? lock : lock_open}
      color={
        isReadOnly
          ? tokens.colors.interactive.danger__resting.hex
          : tokens.colors.interactive.primary__resting.hex
      }
      size={24}
    />
  );
}

export function LockStatusBanner({
  lockStatus,
}: {
  lockStatus?: LockStatus | undefined;
}) {
  const isReadOnly = !(lockStatus?.is_lock_acquired ?? false);

  return (
    <Banner>
      <Banner.Icon>
        <LockIcon isReadOnly={isReadOnly} />
      </Banner.Icon>

      <Banner.Message>
        {`Project is ${isReadOnly ? "read-only" : "editable"}`}
      </Banner.Message>

      {isReadOnly && (
        <Banner.Actions>
          {lockStatus?.lock_info ? (
            <LockInformation lock_info={lockStatus.lock_info} />
          ) : (
            <EnableEditingButton />
          )}
        </Banner.Actions>
      )}
    </Banner>
  );
}

function getLockStatusTooltip(
  isReadOnly: boolean,
  lockInfo: LockInfo | null | undefined,
  now: number,
) {
  if (!isReadOnly) {
    return lockInfo
      ? `Editable. Lock expires ${displayTimeUntil(lockInfo.expires_at, now)}.`
      : "Editable.";
  }

  return lockInfo
    ? `Read-only. Locked by ${lockInfo.user}. Click for details.`
    : "Read-only. Click to enable editing.";
}

type PopoverKind = "lockDetails" | "confirmRelease";

export function LockStatusControl({
  lockStatus,
}: {
  lockStatus?: LockStatus | undefined;
}) {
  const [openPopover, setOpenPopover] = useState<PopoverKind | null>(null);
  const [anchorEl, setAnchorEl] = useState<HTMLButtonElement | null>(null);
  const now = useNow();
  const acquireMutation = useAcquireProjectLock();
  const releaseMutation = useReleaseProjectLock();

  const isReadOnly = !(lockStatus?.is_lock_acquired ?? false);
  const lockInfo = lockStatus?.lock_info;
  const isLockedByOther = isReadOnly && !!lockInfo;
  const isPending = acquireMutation.isPending || releaseMutation.isPending;
  const popoverKind: PopoverKind | null = isLockedByOther
    ? "lockDetails"
    : isReadOnly
      ? null
      : "confirmRelease";

  // Close the popover when the lock state changes, so it does not reopen by
  // itself if the same state comes back later
  if (openPopover !== null && openPopover !== popoverKind) {
    setOpenPopover(null);
  }
  const isPopoverOpen = openPopover !== null;

  const closePopover = () => {
    setOpenPopover(null);
  };

  const handleClick = () => {
    if (isPending) {
      return;
    }

    if (popoverKind === null) {
      acquireMutation.mutate({});
    } else {
      setOpenPopover(isPopoverOpen ? null : popoverKind);
    }
  };

  return (
    <>
      <Tooltip
        title={
          isPopoverOpen ? "" : getLockStatusTooltip(isReadOnly, lockInfo, now)
        }
      >
        <span>
          <LockStatusButton
            variant="ghost"
            ref={setAnchorEl}
            onClick={handleClick}
          >
            <LockIcon isReadOnly={isReadOnly} />
            {isReadOnly ? "Read-only" : "Editable"}
          </LockStatusButton>
        </span>
      </Tooltip>

      {isLockedByOther ? (
        <LockInfoPopover
          anchorEl={anchorEl}
          open={isPopoverOpen}
          onClose={closePopover}
          placement="bottom-start"
          lockInfo={lockInfo}
        />
      ) : (
        <Popover
          anchorEl={anchorEl}
          open={isPopoverOpen}
          onClose={closePopover}
          placement="bottom-start"
          trapFocus
        >
          <Popover.Header>
            <Popover.Title>Set project to read-only?</Popover.Title>
          </Popover.Header>
          <Popover.Content>
            <PageText $marginBottom="0">
              Others will then be able to edit the project.
            </PageText>
          </Popover.Content>
          <LockPopoverActions>
            <GeneralButton
              label="Set to read-only"
              isPending={releaseMutation.isPending}
              disabled={releaseMutation.isPending}
              onClick={() => {
                releaseMutation.mutate(
                  {},
                  {
                    onSuccess: () => {
                      setOpenPopover(null);
                    },
                  },
                );
              }}
            />
            <GeneralButton
              label="Cancel"
              variant="outlined"
              onClick={closePopover}
            />
          </LockPopoverActions>
        </Popover>
      )}
    </>
  );
}
