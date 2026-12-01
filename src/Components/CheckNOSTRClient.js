import React, { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { getSubData } from "@/Helpers/Controlers";

const fetchedClients = new Map();

const parseAddress = (client) => {
  if (!client || !client.startsWith("31990:")) return null;
  let [, pubkey, ...rest] = client.split(":");
  if (!pubkey) return null;
  return { pubkey, d: rest.join(":") };
};

const getDTag = (event) => event.tags?.find((tag) => tag[0] === "d")?.[1] || "";

const getClientData = (event) => {
  try {
    if (!event?.content) return null;
    let content = JSON.parse(event.content);
    let name = content?.display_name || content?.name;
    if (!name) return null;
    let url = event.tags.find((tag) => tag[0] === "r");
    return { name, url: url ? url[1] : "" };
  } catch (err) {
    return null;
  }
};

const fetchClient = (address, client) => {
  if (fetchedClients.has(client)) return fetchedClients.get(client);
  let promise = getSubData(
    [{ kinds: [31990], authors: [address.pubkey], "#d": [address.d] }],
    3000,
  ).then((res) => {
    let latest = res.data
      .filter((event) => getDTag(event) === address.d)
      .sort((a, b) => b.created_at - a.created_at)[0];
    return latest || null;
  });
  fetchedClients.set(client, promise);
  return promise;
};

const getFallbackName = (client, clientName, address) => {
  if (clientName) return clientName;
  if (address) return address.pubkey.substring(0, 10);
  return client;
};

export default function CheckNOSTRClient({ client, clientName = "" }) {
  const nostrClients = useSelector((state) => state.nostrClients);
  const [clientData, setClientData] = useState({ name: "", url: "" });

  useEffect(() => {
    let isMounted = true;
    let address = parseAddress(client);
    let fallback = { name: getFallbackName(client, clientName, address), url: "" };
    if (!address) {
      setClientData(fallback);
      return;
    }
    let cached = getClientData(
      (nostrClients || []).find(
        (item) => item.pubkey === address.pubkey && getDTag(item) === address.d,
      ),
    );
    if (cached) {
      setClientData(cached);
      return;
    }
    setClientData(fallback);
    fetchClient(address, client).then((event) => {
      let data = getClientData(event);
      if (isMounted && data) setClientData(data);
    });
    return () => {
      isMounted = false;
    };
  }, [client, clientName, nostrClients]);

  if (!client) return <>N/A</>;
  return (
    <>
      {clientData.url && (
        <a
          style={{ color: "var(--orange-main)" }}
          target={"_blank"}
          href={clientData.url}
        >
          {clientData.name}
        </a>
      )}
      {!clientData.url && <>{clientData.name}</>}
    </>
  );
}
