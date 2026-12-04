import { Button, Popover } from "@equinor/eds-core-react";
import { tokens } from "@equinor/eds-tokens";
import styled from "styled-components";

export const LockStatusButton = styled(Button)`
  gap: ${tokens.spacings.comfortable.x_small};
  padding-inline: ${tokens.spacings.comfortable.small};
  margin-inline: calc(-1 * ${tokens.spacings.comfortable.small});
  white-space: nowrap;
`;

export const LockPopoverActions = styled(Popover.Actions)`
  justify-content: start;
`;
