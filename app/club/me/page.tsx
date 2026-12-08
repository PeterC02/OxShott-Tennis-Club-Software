"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ClubTop, NamePicker, post, toast, useMe, usePoll, useRoster } from "@/components/club/ui";
import { HomePayload } from "@/lib/club/types";

export default function MyExclusion() {
  const [me, setMe] = useMe();
  const { data } = usePoll<HomePayload>("/api/club/home", 60000);
  const r = useRoster(data?.members);
  const [isSet, setIsSet] = useState<boolean | null>(null);
  const [choosing, setChoosing] = useState(false);

  useEffect(() => {
    if (!me) return setIsSet(null);
    post("/api/club/action", { action: "exclusion.status", memberId: me })
      .then((x) => setIsSet(x.set))
      .catch(() => setIsSet(null));
  }, [me]);

  const save = (avoidId: number | null) =>
    post("/api/club/action", { action: "exclusion", memberId: me, avoidId })
      .then(() => {
        setIsSet(avoidId !== null);
        setChoosing(false);
        toast(avoidId === null ? "Exclusion cleared." : "Saved. The draw will keep you apart.");
      })
      .catch((e) => toast(e.message));

  const others = (data?.members ?? []).filter((m) => m.id !== me);
  return (
    <>
      <ClubTop clubName={data?.clubName} members={data?.members} title="My exclusion" sub="One person you’d rather not play with or against" />
      <main className="c-main stack" style={{ maxWidth: 760 }}>
        {!data ? (
          <p className="note">Loading…</p>
        ) : !me ? (
          <section className="panel">
            <h2>First, who are you?</h2>
            <NamePicker members={data.members} r={r} onPick={(m) => setMe(m.id)} showAll />
          </section>
        ) : (
          <section className="panel">
            <h2>{r.name(me)}</h2>
            <p>
              You can name <b>one</b> member. The draw will never put the two of you on the same court, as partners or
              opponents. It is private: nobody else can see it, including the person named. Only the organiser can see it.
            </p>
            {isSet === null ? (
              <p className="note">Checking…</p>
            ) : isSet && !choosing ? (
              <>
                <p>
                  <b>You have an exclusion set.</b> For privacy it isn’t shown here.
                </p>
                <div className="row">
                  <button className="btn" onClick={() => setChoosing(true)}>
                    Change it
                  </button>
                  <button className="btn warn" onClick={() => save(null)}>
                    Clear it
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="note">Choose the one person:</p>
                <NamePicker members={others} r={r} placeholder="Type their first name" showAll={false} onPick={(m) => save(m.id)} />
                {choosing && (
                  <button className="btn" style={{ marginTop: 10 }} onClick={() => setChoosing(false)}>
                    Cancel
                  </button>
                )}
              </>
            )}
          </section>
        )}
        <p className="note">
          <Link href="/club">Back to sessions</Link>
        </p>
      </main>
    </>
  );
}
