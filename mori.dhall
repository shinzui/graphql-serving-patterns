let Schema =
      https://raw.githubusercontent.com/shinzui/mori-schema/1ed7527a9132dd3f4f2251c2ab7891fadb7006e8/package.dhall
        sha256:30f64b8cbeb90ab5afa76a523b05da707006bc31e886eec0aeb79e36f8b0afa1

in  Schema.Project::{
    , project = Schema.ProjectIdentity::{
      , stableId = Some "project_01m8ag8tmrehpbmtw8m7n92842"
      , name = "graphql-serving-patterns"
      , namespace = "shinzui"
      , type = Schema.PackageType.Other "Documentation"
      , language = Schema.Language.TypeScript
      , lifecycle = Schema.Lifecycle.Experimental
      , description = Some
          "GraphQL serving-edge patterns grounded in Royal's Building Modern Business Applications and upstream Hive Gateway, Pothos, Yoga and Relay sources: in-process federation, query-first and live screens, mutations, and operation governance"
      , domains = [ "GraphQL", "API" ]
      , owners = [ "shinzui" ]
      }
    , repos =
      [ Schema.Repo::{
        , name = "graphql-serving-patterns"
        , github = Some "shinzui/graphql-serving-patterns"
        , localPath = Some "."
        }
      ]
    , dependencies =
      [ "shinzui/okf-profiles"
      , "shinzui/keiro-runtime-business-application-patterns"
      , "shinzui/keiro-runtime-patterns"
      , "shinzui/event-sourcing-full-app-patterns"
      , "graphql-hive/gateway"
      , "graphql-hive/graphql-yoga"
      , "hayes/pothos"
      , "shinzui/relay-pagination"
      ]
    , okfBundles =
      [ Schema.OkfBundle::{
        , name = "serving-patterns"
        , path = "serving-patterns"
        , profileBinding = Some
            (Schema.ProfileBinding.Local "okf/serving-patterns.dhall")
        , okfVersion = "0.2"
        , description = Some
            "GraphQL serving-edge patterns that supplement, diverge from, or record gaps against named upstream and book baselines"
        }
      , Schema.OkfBundle::{
        , name = "book-notes"
        , path = "book-notes"
        , profileBinding = Some
            (Schema.ProfileBinding.Local "okf/book-notes.dhall")
        , okfVersion = "0.2"
        , description = Some
            "Page-checked notes on the GraphQL and live-query passages of the book, and their validation record"
        }
      , Schema.OkfBundle::{
        , name = "friction-log"
        , path = "docs/friction-log"
        , profileBinding = Some
            (Schema.ProfileBinding.Local "docs/friction-log/profile.dhall")
        , okfVersion = "0.2"
        , description = Some
            "Friction met while implementing plans, before triage into bug reports and requests"
        }
      ]
    , docs =
      [ Schema.DocRef::{
        , key = "getting-started"
        , kind = Schema.DocKind.Guide
        , audience = Schema.DocAudience.Module
        , location =
            Schema.DocLocation.LocalFile "serving-patterns/getting-started.md"
        }
      , Schema.DocRef::{
        , key = "architecture-authoring-contract"
        , kind = Schema.DocKind.Guide
        , audience = Schema.DocAudience.Module
        , location =
            Schema.DocLocation.LocalFile
              "serving-patterns/architecture/authoring-contract.md"
        }
      , Schema.DocRef::{
        , key = "architecture-source-map"
        , kind = Schema.DocKind.Reference
        , audience = Schema.DocAudience.Module
        , location =
            Schema.DocLocation.LocalFile
              "serving-patterns/architecture/source-map.md"
        }
      , Schema.DocRef::{
        , key = "book-validation"
        , kind = Schema.DocKind.Reference
        , audience = Schema.DocAudience.Module
        , location = Schema.DocLocation.LocalFile "book-notes/validation.md"
        }
      , Schema.DocRef::{
        , key = "book-graphql-as-the-interface-constraint"
        , kind = Schema.DocKind.Reference
        , audience = Schema.DocAudience.Module
        , location =
            Schema.DocLocation.LocalFile
              "book-notes/graphql-as-the-interface-constraint.md"
        }
      , Schema.DocRef::{
        , key = "book-mutation-results-and-visibility"
        , kind = Schema.DocKind.Reference
        , audience = Schema.DocAudience.Module
        , location =
            Schema.DocLocation.LocalFile
              "book-notes/mutation-results-and-visibility.md"
        }
      , Schema.DocRef::{
        , key = "book-live-queries-and-change-communication"
        , kind = Schema.DocKind.Reference
        , audience = Schema.DocAudience.Module
        , location =
            Schema.DocLocation.LocalFile
              "book-notes/live-queries-and-change-communication.md"
        }
      , Schema.DocRef::{
        , key = "book-the-books-graphql-stack"
        , kind = Schema.DocKind.Reference
        , audience = Schema.DocAudience.Module
        , location =
            Schema.DocLocation.LocalFile "book-notes/the-books-graphql-stack.md"
        }
      , Schema.DocRef::{
        , key = "book-federation-and-graphql-between-systems"
        , kind = Schema.DocKind.Reference
        , audience = Schema.DocAudience.Module
        , location =
            Schema.DocLocation.LocalFile
              "book-notes/federation-and-graphql-between-systems.md"
        }
      , Schema.DocRef::{
        , key = "composition-subgraphs-as-context-adapters"
        , kind = Schema.DocKind.Pattern
        , audience = Schema.DocAudience.Module
        , location =
            Schema.DocLocation.LocalFile
              "serving-patterns/composition/subgraphs-as-context-adapters.md"
        }
      , Schema.DocRef::{
        , key = "composition-entity-ownership-and-the-node-hub"
        , kind = Schema.DocKind.Pattern
        , audience = Schema.DocAudience.Module
        , location =
            Schema.DocLocation.LocalFile
              "serving-patterns/composition/entity-ownership-and-the-node-hub.md"
        }
      , Schema.DocRef::{
        , key = "composition-in-process-execution-and-request-context"
        , kind = Schema.DocKind.Pattern
        , audience = Schema.DocAudience.Module
        , location =
            Schema.DocLocation.LocalFile
              "serving-patterns/composition/in-process-execution-and-request-context.md"
        }
      , Schema.DocRef::{
        , key = "reads-query-first-screens"
        , kind = Schema.DocKind.Pattern
        , audience = Schema.DocAudience.Module
        , location =
            Schema.DocLocation.LocalFile
              "serving-patterns/reads/query-first-screens.md"
        }
      , Schema.DocRef::{
        , key = "reads-batching-and-authorization-fan-in"
        , kind = Schema.DocKind.Pattern
        , audience = Schema.DocAudience.Module
        , location =
            Schema.DocLocation.LocalFile
              "serving-patterns/reads/batching-and-authorization-fan-in.md"
        }
      , Schema.DocRef::{
        , key = "live-change-signals-and-attachment"
        , kind = Schema.DocKind.Pattern
        , audience = Schema.DocAudience.Module
        , location =
            Schema.DocLocation.LocalFile
              "serving-patterns/live/change-signals-and-attachment.md"
        }
      , Schema.DocRef::{
        , key = "live-node-and-connection-subscriptions"
        , kind = Schema.DocKind.Pattern
        , audience = Schema.DocAudience.Module
        , location =
            Schema.DocLocation.LocalFile
              "serving-patterns/live/node-and-connection-subscriptions.md"
        }
      , Schema.DocRef::{
        , key = "commands-single-owner-mutations"
        , kind = Schema.DocKind.Pattern
        , audience = Schema.DocAudience.Module
        , location =
            Schema.DocLocation.LocalFile
              "serving-patterns/commands/single-owner-mutations.md"
        }
      , Schema.DocRef::{
        , key = "operations-persisted-operations-and-plan-artifacts"
        , kind = Schema.DocKind.Pattern
        , audience = Schema.DocAudience.Module
        , location =
            Schema.DocLocation.LocalFile
              "serving-patterns/operations/persisted-operations-and-plan-artifacts.md"
        }
      , Schema.DocRef::{
        , key = "examples-discussion-on-a-document"
        , kind = Schema.DocKind.Pattern
        , audience = Schema.DocAudience.Module
        , location =
            Schema.DocLocation.LocalFile
              "serving-patterns/examples/discussion-on-a-document.md"
        }
      ]
    , dependencyRefs =
      [ Schema.MoriRef::{
        , namespace = "shinzui"
        , name = "keiro-runtime-business-application-patterns"
        }
      ]
    }
