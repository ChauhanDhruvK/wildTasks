import { Redirect, router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, AppState, FlatList, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../auth/AuthProvider';
import { ConnectionStatus } from '../../components/ConnectionStatus';
import { ActionButton } from '../../components/ActionButton';
import { font, radius, space, usePalette } from '../../theme';
import type { Account } from '../../database/types';
import { ValidationMessage } from '../auth/FormInput';
import { Input, Options, Summary } from './Controls';
import { initialQuery, keyOf, roleName, sorts, statuses, titleOf, type Resource } from './model';
import { RecordDialog } from './RecordDialog';
import type { Service } from './service';
import { useDirectory } from './useDirectory';

export function Management({ resource }: { resource: Resource }) {
  const { user, directory } = useAuth();
  const [paused, pause] = useState<typeof user>();
  useEffect(() => {
    const listener = AppState.addEventListener('change', state => {
      if (state !== 'active') pause(user);
    });
    return () => listener.remove();
  }, [user]);
  const allowed = user && (resource === 'projects' || user.type === 'admin');
  const service = useMemo(() => allowed && directory?.(resource), [allowed, directory, resource]);
  if (!user || !service) return <Redirect href={user ? '/dashboard' : '/login'} />;
  // Wait for AuthProvider's fresh foreground profile before revealing the list.
  if (paused === user || AppState.currentState === 'background') return <ActivityIndicator accessibilityLabel="Checking access" />;
  return <Directory key={user.userId + user.type} resource={resource} actor={user} service={service} />;
}

export function Directory({ resource, actor, service }: { resource: Resource; actor: Account; service: Service }) {
  const c = usePalette();
  const list = useDirectory(service, resource, actor);
  const { query, change, search, setSearch, result, busy, notice, reload } = list;
  const [filters, showFilters] = useState(false);
  const [dialog, open] = useState<{ id?: string }>();
  const projects = resource === 'projects';
  const noun = projects ? 'project' : 'user';
  const page = result?.page;
  const pages = page?.pagination;
  const error = result?.error;
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
  const unavailable = offline || !!error;
  const reset = () => { setSearch(''); change(initialQuery(resource)); };
  const muted = { color: c.muted, fontFamily: font.regular };
  return <SafeAreaView style={{ flex: 1, backgroundColor: c.surface }}>
    <FlatList data={page?.items ?? []} keyExtractor={keyOf} onRefresh={reload} refreshing={busy && !!page}
      keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets
      contentContainerStyle={{ gap: space.md, padding: space.lg, maxWidth: 780, width: '100%', alignSelf: 'center' }}
      ListHeaderComponent={<View style={{ gap: space.md }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Home" style={{ justifyContent: 'center', minHeight: 48 }}
          onPress={() => router.dismissTo('/dashboard')}>
          <Text style={{ color: c.primary, fontFamily: font.bold, fontSize: 17 }}>‹  Home</Text>
        </Pressable>
        <Text accessibilityRole="header" style={{ color: c.ink, fontFamily: font.bold, fontSize: 30 }}>
          {projects ? 'Projects' : 'Users'}
        </Text>
        {actor.type === 'admin' && <ActionButton label={'New ' + noun} disabled={unavailable || busy}
          onPress={() => open({})} />}
        <Input label={projects ? 'Search projects' : 'Search email or mobile'} value={search} onChangeText={setSearch} />
        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: space.lg }}>
          <Pressable accessibilityRole="button" accessibilityLabel={filters ? 'Hide filters' : 'Filter and sort'} accessibilityState={{ expanded: filters }} onPress={() => showFilters(!filters)}
            style={{ justifyContent: 'center', minHeight: 48 }}>
            <Text style={{ color: c.primary, fontFamily: font.medium }}>{filters ? 'Hide filters' : 'Filter and sort'}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Clear all" onPress={reset} style={{ justifyContent: 'center', minHeight: 48 }}>
            <Text style={{ color: c.primary, fontFamily: font.medium }}>Clear all</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Refresh" onPress={reload} style={{ justifyContent: 'center', minHeight: 48 }}>
            <Text style={{ color: c.primary, fontFamily: font.medium }}>Refresh</Text>
          </Pressable>
        </View>
        {!filters && !!query.filter && <Text style={muted}>{projects ? 'Status · ' + query.filter : 'Role · ' + roleName(query.filter)}</Text>}
        {filters && <>
          <Options label={projects ? 'Filter status' : 'Filter role'} value={query.filter} select={filter => change({ filter })}
            options={projects ? { '': 'All', ...Object.fromEntries(statuses.map(s => [s,s])) } : { '': 'All', user: 'User', admin: 'Admin' }} />
          <Options label="Sort by" options={sorts[resource]} value={query.sort} select={sort => change({ sort })} />
          <Options label="Direction" options={{ asc: 'Ascending', desc: 'Descending' }}
            value={query.descending ? 'desc' : 'asc'} select={key => change({ descending: key === 'desc' })} />
          <Options label="Per page" options={{ 10: '10', 25: '25', 50: '50' }} value={String(query.limit)}
            select={key => change({ limit: Number(key) })} />
        </>}
        {!!notice && <Text accessibilityLiveRegion="polite" style={{ color: c.ink, fontFamily: font.medium }}>{notice}</Text>}
        <Text accessibilityLiveRegion="polite" style={muted}>
          {offline ? 'Offline' : error ? 'Refresh failed' : busy || !result ? 'Checking server…' : 'Online · Server data'}
          {result?.time ? ' · ' + (unavailable ? 'Previous results ' : 'Updated ') + result.time : ''}
          {result?.cached ? projects ? ' · Encrypted copy' : ' · IDs and roles cached' : ' · Online only'}
        </Text>
        {error && <>
          <ValidationMessage message={error.message} />
          <ActionButton label="Retry" onPress={reload} />
        </>}
        {pages && <Text style={muted}>{pages.totalItems} {resource} · Page {pages.totalPages ? query.page : 0} of {pages.totalPages}</Text>}
      </View>}
      ListEmptyComponent={busy ? <ActivityIndicator accessibilityLabel={'Loading ' + resource} /> : error ? undefined :
        <Text style={{ color: c.ink, fontFamily: font.medium }}>{query.filter || query.search ? 'No matching ' + resource : 'No ' + resource + ' yet'}</Text>}
      renderItem={({ item }) => <Pressable accessibilityRole="button" accessibilityLabel={'View ' + titleOf(item)}
        accessibilityHint={'status' in item ? [item.status, item.startDate, item.endDate].join(', ') :
          [item.type, item.isActive ? 'Active' : 'Inactive', item.mobile].join(', ')}
        onPress={() => open({ id: keyOf(item) })} disabled={unavailable || busy}
        style={({ pressed }) => ({ padding: space.lg, borderRadius: radius.card,
          backgroundColor: pressed ? c.soft : c.card, borderWidth: 1, borderColor: c.line, gap: space.md })}>
        <Summary row={item} />
        <Text style={{ color: c.primary, fontFamily: font.medium }}>View details  ›</Text>
      </Pressable>}
      ListFooterComponent={<View style={{ gap: space.lg }}>
        {pages && pages.totalPages > 1 && <View style={{ flexDirection: 'row', gap: space.sm }}>
          <View style={{ flex: 1 }}><ActionButton outlined label="Previous" disabled={busy || query.page === 1}
            onPress={() => change({ page: query.page - 1 })} /></View>
          <View style={{ flex: 1 }}><ActionButton label="Next" disabled={busy || query.page >= pages.totalPages}
            onPress={() => change({ page: query.page + 1 })} /></View>
        </View>}
        <ConnectionStatus />
      </View>} />
    {dialog && <RecordDialog {...dialog} list={list} actor={actor} service={service} resource={resource} close={() => open(undefined)} />}
  </SafeAreaView>;
}
