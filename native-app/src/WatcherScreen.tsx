import { useEffect, useState } from 'react';
import { Alert, Button, StyleSheet, Text, TextInput, View } from 'react-native';
import { call, type Connection } from './client';

type Contact = { id: string; company: string; role: string; channel: string; blocked: boolean };
type Overview = {
  publications: { id: string; state: string; company: string; text: string }[];
  contacts: Contact[];
  outreach: { id: string; company: string; state: string; outcome: string | null }[];
  canSend: boolean;
};
type Draft = { destination: string; subject: string; body: string; profileVersion: number; accounts: { id: string; label: string }[] };
type Prepared = { id: string; digest: string; expiresAt: string; preview: { from: string; to: string; subject: string; body: string } };
const STATES: Record<string, string> = { pending: 'Préparée', sending: 'En cours', accepted: 'Acceptée par la messagerie', uncertain: 'Incertaine : vérifie sur le PC', declared: 'Déclarée', cancelled: 'Annulée' };
const OUTCOMES: Record<string, string> = { replied: 'Réponse reçue', declined: 'Refus', no_response: 'Pas de réponse' };

/** Guetteur : le téléphone relit et valide, le PC garde les comptes et envoie. */
export function WatcherScreen({ connection }: { connection: Connection }) {
  const [data, setData] = useState<Overview | null>(null);
  const [contact, setContact] = useState<Contact | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [prepared, setPrepared] = useState<Prepared | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const api = <T,>(path: string, body?: unknown) =>
    call<T>(connection.origin, '/api/v1/watcher' + path, connection.session, body ? 'POST' : 'GET', body);
  const run = async (action: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erreur de connexion');
    } finally {
      setBusy(false);
    }
  };
  const reload = async () => {
    setContact(null);
    setDraft(null);
    setPrepared(null);
    setData(await api<Overview>(''));
  };
  useEffect(() => {
    void run(reload);
  }, []);
  const ask = (question: string, action: () => Promise<void>) =>
    Alert.alert('Confirmer', question, [{ text: 'Non' }, { text: 'Oui', onPress: () => void run(action) }]);
  const act = (op: string, id: string, body: object, question: string) =>
    ask(question, async () => {
      await api('/' + op + '/' + encodeURIComponent(id), { ...body, confirm: true });
      await reload();
    });
  const alert = !!error && <Text accessibilityRole="alert">{error}</Text>;

  if (prepared)
    return (
      <View>
        {alert}
        <Text style={styles.heading}>Relis avant d’envoyer</Text>
        <Text>De : {prepared.preview.from}</Text>
        <Text>À : {prepared.preview.to}</Text>
        <Text>Objet : {prepared.preview.subject}</Text>
        <Text style={styles.item}>{prepared.preview.body}</Text>
        <Button
          title="Envoyer ce message"
          disabled={busy}
          onPress={() => act('execute', prepared.id, { digest: prepared.digest }, 'Envoyer ce message à ' + prepared.preview.to + ' ?')}
        />
        <Button title="Ne pas envoyer" onPress={() => void run(reload)} />
      </View>
    );
  if (contact && draft)
    return (
      <View>
        {alert}
        <Text style={styles.heading}>Écrire à {contact.company}</Text>
        <Text>{draft.destination}</Text>
        <TextInput accessibilityLabel="Objet" style={styles.input} value={draft.subject} onChangeText={(subject) => setDraft({ ...draft, subject })} />
        <TextInput accessibilityLabel="Message" style={styles.input} multiline value={draft.body} onChangeText={(body) => setDraft({ ...draft, body })} />
        {draft.accounts.map((account) => (
          <Button
            key={account.id}
            title={'Relire, puis envoyer depuis ' + account.label}
            disabled={busy}
            onPress={() =>
              void run(async () => {
                const { subject, body, profileVersion } = draft;
                setPrepared(await api<Prepared>('/prepare/' + encodeURIComponent(contact.id), { accountId: account.id, subject, body, profileVersion, versionId: null, confirm: true }));
              })
            }
          />
        ))}
        <Button title="Retour" onPress={() => void run(reload)} />
      </View>
    );
  return (
    <View>
      {alert}
      <Text style={styles.heading}>Pistes à trier</Text>
      {data?.publications.map((p) => (
        <View key={p.id} style={styles.item}>
          <Text>{p.company || 'Entreprise non précisée'}</Text>
          <Text>{p.text}</Text>
          <Button title="Écarter" disabled={busy} onPress={() => act('dismiss', p.id, {}, 'Supprimer cette publication ?')} />
        </View>
      ))}
      <Text style={styles.heading}>Contacts</Text>
      {data?.contacts.map((c) => (
        <View key={c.id} style={styles.item}>
          <Text>{c.company} · {c.role}</Text>
          {c.blocked ? (
            <Text>Ne plus contacter</Text>
          ) : (
            <>
              {c.channel === 'email' && data.canSend && (
                <Button
                  title="Écrire"
                  disabled={busy}
                  onPress={() =>
                    void run(async () => {
                      setDraft(await api<Draft>('/draft/' + encodeURIComponent(c.id)));
                      setContact(c);
                    })
                  }
                />
              )}
              <Button title="Ne plus contacter" disabled={busy} onPress={() => act('block', c.id, {}, 'Ne plus jamais contacter ce canal ?')} />
            </>
          )}
        </View>
      ))}
      <Text style={styles.heading}>Prises de contact</Text>
      {data?.outreach.map((o) => (
        <View key={o.id} style={styles.item}>
          <Text>{o.company} · {o.outcome ? OUTCOMES[o.outcome] : (STATES[o.state] ?? o.state)}</Text>
          {!o.outcome &&
            ['accepted', 'declared'].includes(o.state) &&
            Object.entries(OUTCOMES).map(([outcome, label]) => (
              <Button key={outcome} title={label} disabled={busy} onPress={() => act('outcome', o.id, { outcome }, 'Enregistrer : ' + label + ' ?')} />
            ))}
        </View>
      ))}
      <Button title="Actualiser" disabled={busy} onPress={() => void run(reload)} />
    </View>
  );
}
const styles = StyleSheet.create({
  heading: { fontSize: 18, fontWeight: '600', marginTop: 16 },
  item: { paddingVertical: 8 },
  input: { borderWidth: 1, borderColor: '#8894a8', borderRadius: 8, padding: 10, marginVertical: 6 },
});
