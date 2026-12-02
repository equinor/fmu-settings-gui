import { Accordion, Icon, Typography } from "@equinor/eds-core-react";
import { checkbox, info_circle, warning_filled } from "@equinor/eds-icons";
import { tokens } from "@equinor/eds-tokens";
import { Link } from "@tanstack/react-router";
import { useState } from "react";

import { type Task, useTaskList } from "#services/tasks";
import { PageHeader, PageText } from "#styles/common";
import {
  TaskCompletedLabel,
  TaskRow,
  TaskSection,
  TasksProgressLabel,
} from "./TaskList.style";

function getTaskIcon(task: Task) {
  if (task.done) {
    return {
      data: checkbox,
      color: tokens.colors.interactive.success__resting.hex,
    };
  }

  return task.required
    ? {
        data: warning_filled,
        color: tokens.colors.interactive.warning__resting.hex,
      }
    : {
        data: info_circle,
        color: tokens.colors.text.static_icons__secondary.hex,
      };
}

function TaskRows({
  tasks,
  onNavigate,
}: {
  tasks: Task[];
  onNavigate: (() => void) | undefined;
}) {
  return tasks.map((task) => (
    <TaskRow key={task.id}>
      <Icon {...getTaskIcon(task)} size={16} />
      {task.done ? (
        <TaskCompletedLabel>{task.label}</TaskCompletedLabel>
      ) : (
        <Typography link as={Link} to={task.to} onClick={onNavigate}>
          {task.label}
        </Typography>
      )}
    </TaskRow>
  ));
}

export function TaskSections({
  tasks,
  onNavigate,
  showGuidance,
}: {
  tasks: Task[];
  onNavigate?: () => void;
  showGuidance?: boolean;
}) {
  return (
    <>
      <TaskSection>
        <PageHeader
          $variant="h6"
          $marginBottom={tokens.spacings.comfortable.x_small}
        >
          Required for Sumo upload
        </PageHeader>
        <TaskRows
          tasks={tasks.filter((task) => task.required)}
          onNavigate={onNavigate}
        />
      </TaskSection>
      <TaskSection>
        <PageHeader
          $variant="h6"
          $marginBottom={tokens.spacings.comfortable.x_small}
        >
          RMS and mappings
        </PageHeader>
        {showGuidance && (
          <PageText
            $marginTop={tokens.spacings.comfortable.small}
            $marginBottom={tokens.spacings.comfortable.x_small}
          >
            Map RMS model names to SMDA names. The mappings are used in data
            exports and available in Sumo for other applications.
          </PageText>
        )}
        <TaskRows
          tasks={tasks.filter((task) => !task.required)}
          onNavigate={onNavigate}
        />
      </TaskSection>
    </>
  );
}

export function TaskList() {
  const tasks = useTaskList();
  const requiredTasks = tasks.filter((task) => task.required);
  const completedCount = requiredTasks.filter((task) => task.done).length;
  const allRequiredDone = completedCount === requiredTasks.length;
  const [open, setOpen] = useState(!allRequiredDone);

  if (tasks.length === 0) {
    return null;
  }

  return (
    <Accordion>
      <Accordion.Item isExpanded={open} onExpandedChange={setOpen}>
        <Accordion.Header>
          Project setup checklist
          <TasksProgressLabel $allDone={allRequiredDone}>
            {completedCount} / {requiredTasks.length} required steps complete
          </TasksProgressLabel>
        </Accordion.Header>
        <Accordion.Panel>
          <TaskSections tasks={tasks} showGuidance />
        </Accordion.Panel>
      </Accordion.Item>
    </Accordion>
  );
}
