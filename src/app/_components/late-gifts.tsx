"use client";

import { Checkbox } from "~/components/ui/checkbox";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldLabel,
} from "~/components/ui/field";
import { api } from "~/trpc/react";

/**
 * "Late gifts welcome" (16 Dec): anyone with a wishlist this Christmas can
 * say a gift that arrives after Christmas is fine. From the last-order date,
 * their list comes first for "Pick up one nobody's gifted yet". Shown to
 * everyone with a list, gift or no gift, so it never hints at a surprise.
 */
export function LateGifts() {
  const utils = api.useUtils();
  const { data } = api.profile.lateGifts.useQuery();
  const set = api.profile.setLateGifts.useMutation({
    onMutate: async ({ welcome }) => {
      await utils.profile.lateGifts.cancel();
      utils.profile.lateGifts.setData(undefined, { welcome });
    },
    onSettled: () => void utils.profile.lateGifts.invalidate(),
  });
  if (!data) return null;

  return (
    <section
      aria-labelledby="late-gifts"
      className="label-stock w-full overflow-hidden"
    >
      <div className="flex flex-col gap-3 p-5 sm:p-6">
        <h2
          id="late-gifts"
          className="font-expanded text-ink text-xl leading-tight font-extrabold"
        >
          After Christmas is fine too
        </h2>
        <Field orientation="horizontal">
          <Checkbox
            id="late-gifts-welcome"
            checked={data.welcome}
            disabled={set.isPending}
            onCheckedChange={(v) => set.mutate({ welcome: v === true })}
          />
          <FieldContent>
            <FieldLabel htmlFor="late-gifts-welcome" className="text-ink">
              Happy to get a gift after Christmas
            </FieldLabel>
            <FieldDescription className="text-ink-soft">
              Once the last day to order for Christmas has passed, Santas still
              picking up see your list sooner. You can change this any time.
            </FieldDescription>
          </FieldContent>
        </Field>
      </div>
    </section>
  );
}
