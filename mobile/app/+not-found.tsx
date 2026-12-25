import { Preview } from '../src/components/Preview';

export default function NotFound() {
  return <Preview icon="missing" title="Page not found"
    description="This link does not match a screen in this version of wildTasks." />;
}
