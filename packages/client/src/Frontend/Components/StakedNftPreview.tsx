import { t } from "@frontend/i18n/locale";
import { type ReactNode, useEffect, useState } from "react";
import styled from "styled-components";
import type { Address, PublicClient } from "viem";

import { readStakedNftImage } from "./stakedNftImage";
import { WalletActionDialog } from "./WalletActionDialog";

const Frame = styled.div`
  display: grid;
  min-height: 160px;
  place-items: center;
  padding: 8px;
  overflow: hidden;
  border: 1px solid #314862;
  border-radius: 6px;
  background: #0a1421;
  text-align: center;

  img {
    display: block;
    width: 100%;
    max-height: min(57vh, 420px);
    object-fit: contain;
  }

  p {
    margin: 0;
    padding: 12px;
    color: #bfd0e7;
  }
`;

export function StakedNftPreview({
  publicClient,
  locker,
  tokenId,
  blockNumber,
  renderTrigger,
}: {
  publicClient: PublicClient;
  locker: Address;
  tokenId: bigint;
  blockNumber: bigint;
  renderTrigger: (open: () => void) => ReactNode;
}) {
  const [openedAt, setOpenedAt] = useState<bigint>();
  return (
    <>
      {renderTrigger(() => setOpenedAt(blockNumber))}
      {openedAt !== undefined && (
        <PreviewContent
          publicClient={publicClient}
          locker={locker}
          tokenId={tokenId}
          blockNumber={openedAt}
          onClose={() => setOpenedAt(undefined)}
        />
      )}
    </>
  );
}

function PreviewContent({
  publicClient,
  locker,
  tokenId,
  blockNumber,
  onClose,
}: {
  publicClient: PublicClient;
  locker: Address;
  tokenId: bigint;
  blockNumber: bigint;
  onClose: () => void;
}) {
  const [image, setImage] = useState<string>();
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const abort = new AbortController();
    void readStakedNftImage(
      publicClient,
      locker,
      tokenId,
      blockNumber,
      abort.signal,
    )
      .then((url) => {
        if (!abort.signal.aborted) setImage(url);
      })
      .catch(() => {
        if (!abort.signal.aborted) setFailed(true);
      });
    return () => abort.abort();
  }, [publicClient, locker, tokenId, blockNumber]);

  return (
    <WalletActionDialog title={t("质押 NFT #{0}", tokenId)} onClose={onClose}>
      <Frame>
        {failed ? (
          <p role="status">{t("暂时无法加载 NFT 图片。")}</p>
        ) : (
          <>
            {!loaded && <p role="status">{t("正在加载 NFT 图片…")}</p>}
            {image && (
              <img
                src={image}
                alt={t("质押 NFT #{0}", tokenId)}
                referrerPolicy="no-referrer"
                style={{ display: loaded ? "block" : "none" }}
                onLoad={() => setLoaded(true)}
                onError={() => setFailed(true)}
              />
            )}
          </>
        )}
      </Frame>
    </WalletActionDialog>
  );
}
