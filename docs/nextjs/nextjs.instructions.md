<general_nextjs>

- Use icons from @phosphor-icons/react package.
- Do not overengineer solutions. Avoid creating new types unless absolutely needed and minimize changes. Check for duplicated types. Use a types.ts class to store all types.
  </general_nextjs>

<formatting_nextjs>

- Put an empty line after a const declaration. If there are multiple constants, only put empty line after the last one.
  </formatting_nextjs>

<nextjs_features>

## TypeScript Modern Features

- Use `satisfies` for Type Validation Without Losing Inference
- Use Const Type Parameters for Literal Preservation
- Use Inferred Type Predicates
- Use Modern Module Settings:

```json
{
  "compilerOptions": {
    "target": "ES2024",
    "strict": true,
    "noUncheckedIndexedAccess": true
  }
}
```

- Prefer Types Over Enums When Using erasableSyntaxOnly
- Use ESM Path Helpers
- Use Object.groupBy and Map.groupBy
- Next.js 16 uses Turbopack as the default bundler for development. No additional configuration is needed.
- Use proxy.ts instead of middleware.ts
- Always Await Dynamic APIs params, searchParams, cookies, headers
- Use React 19 Features:

```typescript
"use client";
import { useActionState, useOptimistic } from "react";
function Form() {
  const [state, formAction, isPending] = useActionState(submitForm, null);
  return (
    <form action={formAction}>
      <button disabled={isPending}>Submit</button>
    </form>
  );
}
```

- Use Server Actions:

```typescript
async function createPost(formData: FormData) {
  "use server";

  const title = formData.get("title") as string;
  await db.posts.create({ data: { title } });
  revalidatePath("/posts");
}
```

</nextjs_features>
