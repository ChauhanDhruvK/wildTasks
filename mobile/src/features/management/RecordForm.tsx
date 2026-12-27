import { Pressable, Text, View } from 'react-native';
import { space, usePalette } from '../../theme';
import { Input, Options } from './Controls';
import { statuses, type Fields, type Resource } from './model';
import { ValidationMessage } from '../auth/FormInput';

function DateInput({ label, value, error, set }: {
  label: string; value: string; error?: string; set: (date: string) => void;
}) {
  const c = usePalette();
  function choose(offset: number) {
    const now = new Date();
    const today = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
    const entered = new Date(value + 'T00:00:00Z');
    const day = offset && Number.isFinite(entered.valueOf()) ? entered : today;
    day.setUTCDate(day.getUTCDate() + offset);
    set(day.toISOString().slice(0, 10));
  }
  return <View>
    <Input label={label} value={value} placeholder="YYYY-MM-DD" error={error} onChangeText={set} />
    <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
      {['Previous day', 'Today', 'Next day'].map((text, i) =>
        <Pressable key={text} accessibilityRole="button" accessibilityLabel={label + ', ' + text}
          style={{ minHeight: 48, justifyContent: 'center', paddingHorizontal: 10 }} onPress={() => choose(i - 1)}>
          <Text style={{ color: c.primary }}>{text}</Text>
        </Pressable>)}
    </View>
  </View>;
}

export function RecordForm({ resource, values, errors, update }: {
  resource: Resource; values: Fields; errors: Record<string, string>; update: (change: Partial<Fields>) => void;
}) {
  const c = usePalette();
  return <View style={{ gap: space.lg }}>
    {resource === 'projects' ? <>
      <Input label="Project name" value={values.projectName} error={errors.projectName}
        onChangeText={projectName => update({ projectName })} autoCapitalize="sentences" />
      <Options label="Status" options={Object.fromEntries(statuses.map(x => [x,x]))}
        value={values.status} select={status => update({ status: status as Fields['status'] })} />
      <ValidationMessage message={errors.status} />
      <DateInput label="Start date" value={values.startDate} error={errors.startDate} set={startDate => update({ startDate })} />
      <DateInput label="End date" value={values.endDate} error={errors.endDate} set={endDate => update({ endDate })} />
    </> : <>
      <Input label="Email address" keyboardType="email-address" value={values.email} error={errors.email}
        onChangeText={email => update({ email })} />
      <Input label="Mobile number" keyboardType="phone-pad" value={values.mobile} error={errors.mobile}
        onChangeText={mobile => update({ mobile })} />
      <Options label="Role" options={{ user: 'User', admin: 'Admin' }} value={values.type}
        select={type => update({ type: type as Fields['type'] })} />
      <ValidationMessage message={errors.type} />
      <Options label="Account" options={{ inactive: 'Inactive', active: 'Active' }}
        value={values.isActive ? 'active' : 'inactive'} select={key => update({ isActive: key === 'active' })} />
      <ValidationMessage message={errors.isActive} />
      <Text style={{ color: c.muted }}>Verify identity before activation. Role, email or access changes can end existing sessions.</Text>
    </>}
  </View>;
}
