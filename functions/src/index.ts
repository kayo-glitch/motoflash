import * as admin from "firebase-admin";
import { onDocumentCreated, onDocumentUpdated } from "firebase-functions/v2/firestore";

// Inicializa com credenciais explícitas do projeto
admin.initializeApp({
  credential: admin.credential.applicationDefault(),
  projectId: "motoflash-irece",
  databaseURL: "https://motoflash-irece-default-rtdb.firebaseio.com"
});

const db = admin.firestore();
db.settings({ ignoreUndefinedProperties: true });

export const onNewChatMessage = onDocumentCreated(
  "corridas/{rideId}/mensagens/{msgId}",
  async (event) => {
    const msg = event.data?.data();
    if (!msg) return;
    const rideId = event.params.rideId;
    const rideSnap = await db.doc(`corridas/${rideId}`).get();
    const ride = rideSnap.data();
    if (!ride) return;
    const targetToken: string | undefined =
      msg.senderRole === "driver" ? ride.passengerFcmToken : ride.driverFcmToken;
    if (!targetToken) { console.log("Sem token para destinatário"); return; }

    const senderName = msg.senderName || (msg.senderRole === "driver" ? "Piloto" : "Passageiro");
    const text = String(msg.text || "Nova mensagem");
    const body = text.length > 120 ? `${text.slice(0, 117)}...` : text;
    await sendPush(targetToken, `💬 ${senderName}`, body);
  }
);

export const onNewRide = onDocumentCreated(
  "corridas/{rideId}",
  async (event) => {
    const ride = event.data?.data();
    if (!ride || ride.status !== "pending") return;

    const origem   = ride.origemFormatado || ride.origemRua || "Local não informado";
    const destino  = ride.destino || ride.destinoRua || "Destino não informado";
    const passageiro = ride.clienteNome || "Passageiro";
    const rideCity = String(ride.city || "").trim();

    console.log(`Nova corrida de ${passageiro}: ${origem} → ${destino}`);

    try {
      // Só envia para motoristas ONLINE
      const driversSnap = await db.collection("drivers").where("isOnline", "==", true).get();
      console.log(`Encontrou ${driversSnap.size} motoristas`);

      if (driversSnap.empty) {
        console.log("Nenhum motorista cadastrado");
        return;
      }

      // Bloqueio mútuo e silencioso: se passageiro bloqueou motorista
      // ou motorista bloqueou passageiro, a corrida nem aparece via push.
      const blockedDriverIds = new Set<string>();
      if (ride.clienteId) {
        const [blockedByPassengerSnap, passengerBlockedBySnap] = await Promise.all([
          db.collection("blacklist").where("blockerUid", "==", ride.clienteId).get(),
          db.collection("blacklist").where("blockedUid", "==", ride.clienteId).get(),
        ]);

        blockedByPassengerSnap.docs.forEach((doc) => {
          const blockedUid = doc.data().blockedUid;
          if (blockedUid) blockedDriverIds.add(blockedUid);
        });

        passengerBlockedBySnap.docs.forEach((doc) => {
          const blockerUid = doc.data().blockerUid;
          if (blockerUid) blockedDriverIds.add(blockerUid);
        });
      }

      const sends = driversSnap.docs.map(async (d) => {
        if (blockedDriverIds.has(d.id)) {
          console.log(`Motorista ${d.id} filtrado por blacklist`);
          return;
        }
        const driverData = d.data();
        let driverCity = String(driverData.city || "").trim();
        if (rideCity) {
          if (!driverCity) {
            const userSnap = await db.doc(`users/${d.id}`).get();
            driverCity = String(userSnap.data()?.city || "").trim();
          }
          if (driverCity !== rideCity) {
            console.log(`Motorista ${d.id} filtrado por cidade (${driverCity} != ${rideCity})`);
            return;
          }
        }
        const token = driverData.fcmToken;
        if (!token) { console.log(`Motorista ${d.id} sem token FCM`); return; }
        console.log(`Enviando push para motorista ${d.id}`);
        await sendPush(token, `🏍️ Nova corrida! — ${passageiro}`, `De: ${origem}\nPara: ${destino}`);
      });

      await Promise.allSettled(sends);
      console.log("✅ Pushes enviados");
    } catch (e: any) {
      console.error("❌ Erro ao buscar motoristas:", e.message);
    }
  }
);

export const onRideAccepted = onDocumentUpdated(
  "corridas/{rideId}",
  async (event) => {
    const before = event.data?.before.data();
    const after  = event.data?.after.data();
    if (!before || !after) return;
    if (before.status !== "pending" || after.status !== "accepted") return;
    const token = after.passengerFcmToken;
    if (!token) { console.log("Passageiro sem token FCM"); return; }
    const driverName = after.driverName || "Piloto MotoFlash";
    const plate      = after.driverPlate || "";
    await sendPush(token, "✅ Piloto a caminho!", `${driverName} aceitou sua corrida — ${plate}`);
  }
);

export const onDriverApproved = onDocumentUpdated(
  "users/{uid}",
  async (event) => {
    const before = event.data?.before.data();
    const after = event.data?.after.data();
    if (!before || !after) return;
    if (before.is_approved === true || after.is_approved !== true) return;

    const driverSnap = await db.doc(`drivers/${event.params.uid}`).get();
    const token = driverSnap.data()?.fcmToken || after.fcmToken;
    if (!token) {
      console.log(`Motorista ${event.params.uid} aprovado sem token FCM`);
      return;
    }

    await sendPush(
      token,
      "Perfil aprovado",
      "Parabéns! Seu perfil no MotoFlash foi aprovado. Já pode ficar online!"
    );
  }
);

async function sendPush(token: string, title: string, body: string) {
  try {
    const result = await admin.messaging().send({
      token,
      notification: { title, body },
      android: {
        priority: "high",
        notification: {
          sound: "default",
          channelId: "motoflash",
          vibrateTimingsMillis: [0, 300, 100, 300],
        } as any,
      },
      apns: {
        payload: {
          aps: {
            sound: "default",
          },
        },
      },
      webpush: {
        notification: {
          title, body,
          icon: "/icon-192.png",
          badge: "/icon-192.png",
          tag: "motoflash",
          renotify: true,
          vibrate: [300, 100, 300],
        } as any,
        fcmOptions: { link: "/" },
      },
    });
    console.log(`✅ Push enviado com sucesso: ${result}`);
  } catch (e: any) {
    console.error(`❌ Erro push: ${e.message}`);
  }
}
