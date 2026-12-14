"use client";

import { toast } from "react-hot-toast";

import { api } from "~/trpc/react";

/**
 * "Nobody left out" (owner, 7 Dec): from 14 December, next to "Pick up
 * another", a button for a wishlist nobody has gifted yet this Christmas:
 * from this group (or workplace) first, else from another open group.
 */
export function NobodyLeftOutButton({
  groupId,
  onPicked,
}: {
  /** the friends/community group you're picking up in; null for your workplace */
  groupId: string | null;
  onPicked: () => void;
}) {
  const { data: status } = api.season.status.useQuery();
  const utils = api.useUtils();
  const { data: counts } = api.wishlist.waitingCounts.useQuery(
    { groupId },
    { enabled: !!status?.nobodyLeftOut },
  );
  const claim = api.wishlist.claimUngifted.useMutation({
    onSuccess: (r) => {
      toast.success(
        r.from === "here"
          ? "Picked up a wishlist nobody has gifted yet"
          : "Everyone here has a gift, so you've picked up a list from another group that has none yet",
      );
      onPicked();
      void utils.wishlist.waitingCounts.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });
  if (!status?.nobodyLeftOut) return null;
  const total = counts ? counts.here + counts.elsewhere : null;
  return (
    <>
      <button
        type="button"
        disabled={claim.isPending}
        onClick={() => claim.mutate({ groupId })}
        className="btn-post shrink-0"
      >
        {claim.isPending ? "Finding…" : "Pick up one nobody's gifted yet"}
      </button>
      {total !== null && (
        <p
          role="status"
          className="text-frost-soft w-full text-sm sm:order-last"
        >
          {total === 0 ? (
            "Everyone taking part has had a gift. Nobody left out!"
          ) : (
            <>
              <strong className="text-frost tabular">{people(total)}</strong>{" "}
              still waiting for a first gift
              {counts!.here > 0 && counts!.elsewhere > 0
                ? `: ${counts!.here} here, ${counts!.elsewhere} in other groups.`
                : counts!.here > 0
                  ? ", all here."
                  : ", all in other groups."}
            </>
          )}
        </p>
      )}
    </>
  );
}

const people = (n: number) => (n === 1 ? "1 person" : `${n} people`);
