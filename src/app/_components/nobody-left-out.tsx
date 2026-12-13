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
  const claim = api.wishlist.claimUngifted.useMutation({
    onSuccess: (r) => {
      toast.success(
        r.from === "here"
          ? "Picked up a wishlist nobody has gifted yet"
          : "Everyone here has a gift, so you've picked up a list from another group that has none yet",
      );
      onPicked();
    },
    onError: (e) => toast.error(e.message),
  });
  if (!status?.nobodyLeftOut) return null;
  return (
    <button
      type="button"
      disabled={claim.isPending}
      onClick={() => claim.mutate({ groupId })}
      className="btn-post shrink-0"
    >
      {claim.isPending ? "Finding…" : "Pick up one nobody's gifted yet"}
    </button>
  );
}
