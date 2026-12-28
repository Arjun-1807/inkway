import { useRouter } from "next/navigation";
import { useState } from "react";
import { deleteReplay } from "@/lib/store";
import { Popup } from "./Popup";
import styles from "./Popup.module.css";

export function DeleteMap({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [failed, setFailed] = useState(false);

  const remove = async () => {
    if (await deleteReplay()) router.replace("/");
    else setFailed(true);
  };

  return (
    <Popup title="Delete this map?" onClose={onClose}>
      <p>
        This removes the map from this browser for good. To see it again, you’d have to upload your Timeline file
        again. GIFs you’ve already saved or shared aren’t affected.
      </p>
      {failed && (
        <p role="alert">
          Your browser didn’t confirm that the map was deleted. To be sure, clear this site’s data in your browser
          settings.
        </p>
      )}
      <div className={styles.actions}>
        <button onClick={onClose}>Keep map</button>
        <button className={styles.danger} onClick={() => void remove()}>
          Delete map
        </button>
      </div>
    </Popup>
  );
}
