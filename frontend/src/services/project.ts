import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { toast } from "react-toastify";

import {
  type FmuProject,
  type Options,
  type ProjectGetProjectData,
  projectGetLockStatus,
  projectGetProject,
} from "#client";
import {
  projectGetLockStatusQueryKey,
  projectGetProjectQueryKey,
  projectPostLockAcquireMutation,
  projectPostLockReleaseMutation,
  sessionGetSessionOptions,
} from "#client/@tanstack/react-query.gen";
import type { LockStatus, ProjectGetMappingsData } from "#client/types.gen";
import { projectLockStatusRefetchInterval } from "#config";
import {
  HTTP_STATUS_401_UNAUTHORIZED,
  HTTP_STATUS_404_NOT_FOUND,
  HTTP_STATUS_422_UNPROCESSABLE_CONTENT,
} from "#utils/api";
import type { QueryServiceBase } from "#utils/query";

export type MappingsPathOptions = ProjectGetMappingsData["path"];

type GetProject = QueryServiceBase<FmuProject> & {
  errorCode?: string;
  lockStatus?: LockStatus;
  rmsExpiresAt?: string | null;
};

type MappingsPathsKeys = "stratigraphyRms" | "wellboreRms";

export const mappingsPaths: Record<MappingsPathsKeys, MappingsPathOptions> = {
  stratigraphyRms: {
    mapping_type: "stratigraphy",
    source_system: "rms",
  },
  wellboreRms: {
    mapping_type: "wellbore",
    source_system: "rms",
  },
} as const;

export function useProject(options?: Options<ProjectGetProjectData>) {
  const { data: project } = useSuspenseQuery(
    queryOptions({
      queryFn: async ({ queryKey, signal }) => {
        try {
          const { data } = await projectGetProject({
            ...options,
            ...queryKey[0],
            signal,
            throwOnError: true,
          });

          return { status: true, data };
        } catch (error) {
          if (isAxiosError(error)) {
            const errorStatus = error.response?.status;
            // Use normal handling for unauthorized response
            if (errorStatus === HTTP_STATUS_401_UNAUTHORIZED) {
              throw error;
            }

            if (
              errorStatus === HTTP_STATUS_404_NOT_FOUND ||
              errorStatus === HTTP_STATUS_422_UNPROCESSABLE_CONTENT
            ) {
              let text = "";
              if (error.response?.data && "detail" in error.response.data) {
                // eslint-disable-next-line @typescript-eslint/no-unsafe-member-access
                text = String(error.response.data.detail);
              }
              let errorCode: string | undefined;
              if (error.response?.data && "code" in error.response.data) {
                // eslint-disable-next-line @typescript-eslint/no-unsafe-member-access
                errorCode = String(error.response.data.code);
              }

              return {
                status: false,
                text,
                errorStatus,
                errorCode,
              };
            }
          }

          throw error;
        }
      },
      queryKey: projectGetProjectQueryKey(options),
    }),
  );

  const queryClient = useQueryClient();

  const { data: lockStatus } = useQuery({
    ...queryOptions({
      queryFn: async ({ queryKey, signal }) => {
        const previousLockStatus = queryClient.getQueryData<LockStatus>(
          projectGetLockStatusQueryKey(),
        );
        const { data } = await projectGetLockStatus({
          ...options,
          ...queryKey[0],
          signal,
          throwOnError: true,
        });

        if (previousLockStatus) {
          const currentIsReadOnly = !data.is_lock_acquired;
          const previousIsReadOnly = !previousLockStatus.is_lock_acquired;

          if (currentIsReadOnly && !previousIsReadOnly) {
            toast.info(
              'Project is now read-only. To edit it again, click "Read-only" in the top bar',
            );
          }

          if (!currentIsReadOnly && previousIsReadOnly) {
            toast.info("Project is now open for editing");
          }
        }

        return data;
      },
      queryKey: projectGetLockStatusQueryKey(options),
    }),
    refetchInterval: projectLockStatusRefetchInterval * 1000,
    enabled: project.status && project.data !== undefined,
  });

  const { data: sessionData } = useQuery({
    ...sessionGetSessionOptions(),
    enabled: project.status && project.data !== undefined,
  });

  const rmsExpiresAt = sessionData?.rms_expires_at;

  return {
    ...project,
    lockStatus,
    rmsExpiresAt,
  } as GetProject;
}

export function useAcquireProjectLock() {
  const queryClient = useQueryClient();

  return useMutation({
    ...projectPostLockAcquireMutation(),
    onSuccess: async () => {
      const lockStatusQueryKey = projectGetLockStatusQueryKey();
      await Promise.all([
        queryClient.invalidateQueries(
          { queryKey: lockStatusQueryKey },
          { throwOnError: true },
        ),
        queryClient.invalidateQueries({
          queryKey: projectGetProjectQueryKey(),
        }),
      ]);

      // The API responds with success even when the lock is not acquired, so
      // check the refreshed status and fail the mutation if it did not change
      const lockStatus =
        queryClient.getQueryData<LockStatus>(lockStatusQueryKey);
      if (!lockStatus?.is_lock_acquired) {
        throw new Error(
          "Project remains read-only. " +
            (lockStatus?.last_lock_acquire_error ?? ""),
        );
      }
    },
    meta: {
      errorPrefix: "Error enabling editing",
    },
  });
}

export function useReleaseProjectLock() {
  const queryClient = useQueryClient();

  return useMutation({
    ...projectPostLockReleaseMutation(),
    onSuccess: async () => {
      const lockStatusQueryKey = projectGetLockStatusQueryKey();
      await queryClient.invalidateQueries(
        { queryKey: lockStatusQueryKey },
        { throwOnError: true },
      );

      // The API responds with success even when the release fails, so check
      // the refreshed status and fail the mutation if it did not change
      const lockStatus =
        queryClient.getQueryData<LockStatus>(lockStatusQueryKey);
      if (lockStatus?.is_lock_acquired) {
        throw new Error(
          "Project remains editable. " +
            (lockStatus.last_lock_release_error ?? ""),
        );
      }
    },
    meta: {
      errorPrefix: "Error setting project to read-only",
    },
  });
}
