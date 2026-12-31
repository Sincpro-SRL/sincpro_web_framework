"""The imports of story 116 on sincpro_framework, in memory: what story 117 opens.

    pip install "sincpro-framework[fastapi]"
    uvicorn imports_service:app --port 8765        # from this folder

The contract beside it is what this service publishes; write it again after changing the model,
then `make codegen-fixtures`:

    python -m sincpro_framework.entrypoints export-client-contract imports_service:gateway .

Context: story 116 speaks to a server written in TypeScript, and a server of our own agrees with us
by construction. This one does not know web-framework: it is where a lost upload was found.
"""

from dataclasses import dataclass, field
from datetime import date, timedelta
from decimal import Decimal
from enum import StrEnum

from fastapi.middleware.cors import CORSMiddleware
from sincpro_framework import DataTransferObject, Feature, UseFramework
from sincpro_framework.context import InMemoryContexts
from sincpro_framework.data_layer.object_storage import (
    Access,
    FileType,
    InMemoryObjectStore,
    ObjectStorage,
)
from sincpro_framework.data_layer.repositories import MemoryRepository
from sincpro_framework.ddd import (
    All,
    Condition,
    DomainError,
    Edit,
    Entity,
    EntityEdits,
    EntityID,
    Get,
    MultiLanguage,
    Presentation,
    ResponseEdit,
    ResponsePaginatedQuery,
    ResponseRecord,
    Search,
    StoredFile,
    When,
)
from sincpro_framework.ddd.criteria import Operator
from sincpro_framework.entrypoints import FastApiGateway
from sincpro_framework.entrypoints.entrypoint.decorators import rest


class ShipmentState(StrEnum):
    ORDERED = "ordered"
    INVOICED = "invoiced"
    PACKED = "packed"
    SHIPPED = "shipped"
    CUSTOMS = "customs"
    RECEIVED = "received"
    CANCELLED = "cancelled"

    @classmethod
    def translations(cls) -> MultiLanguage:
        return MultiLanguage("Stage", es="Etapa")

    @classmethod
    def choice_translations(cls) -> dict[str, MultiLanguage]:
        return {
            cls.ORDERED: MultiLanguage("Order", es="Pedido"),
            cls.INVOICED: MultiLanguage("Invoice", es="Factura"),
            cls.PACKED: MultiLanguage("Packing list", es="Packing list"),
            cls.SHIPPED: MultiLanguage("Shipment", es="Embarque"),
            cls.CUSTOMS: MultiLanguage("Customs", es="Aduana"),
            cls.RECEIVED: MultiLanguage("Received", es="Recibida"),
            cls.CANCELLED: MultiLanguage("Cancelled", es="Anulada"),
        }


# «Cancelled» is a way out, never a stage.
WAY = [state for state in ShipmentState if state is not ShipmentState.CANCELLED]


def since(state: ShipmentState) -> list[ShipmentState]:
    """What a stage asks for is asked from it on: that is what makes it a requirement to reach it."""
    return WAY[WAY.index(state) :]


def named(english: str, spanish: str) -> dict[str, MultiLanguage]:
    return {"label": MultiLanguage(english, es=spanish)}


@dataclass
class Shipment(Entity):
    code: str = field(metadata=named("Import", "Importación"))
    supplier: str = field(metadata=named("Supplier", "Proveedor"))
    country: str = field(default="", metadata=named("From", "Origen"))
    value: Decimal = field(default=Decimal("0"), metadata=named("Value", "Valor"))
    state: ShipmentState = ShipmentState.ORDERED
    invoice_number: str = field(default="", metadata=named("Invoice number", "N.º de factura"))
    invoice: StoredFile | None = field(
        default=None, metadata=named("Invoice, in PDF", "Factura en PDF")
    )
    packages: int | None = field(default=None, metadata=named("Packages", "Bultos"))
    packing_list: StoredFile | None = field(
        default=None, metadata=named("Packing list, in PDF", "Packing list en PDF")
    )
    bill_of_lading: str = field(
        default="", metadata=named("Bill of lading", "Conocimiento de embarque")
    )
    arrives_at: date | None = field(default=None, metadata=named("Arrives", "Llega"))
    customs_declaration: StoredFile | None = field(
        default=None, metadata=named("Customs declaration", "Declaración de aduana")
    )

    @classmethod
    def translations(cls) -> MultiLanguage:
        return MultiLanguage("Import", es="Importación")

    @classmethod
    def DEFAULT_DISPLAY(cls) -> str:
        return "code"

    presentation = Presentation["Shipment"](
        readonly=lambda s: (s.code, s.state),
        required_when=lambda s: (
            When(
                Condition.on(s.state, Operator.IN, since(ShipmentState.INVOICED)),
                s.invoice_number,
                s.invoice,
            ),
            When(
                Condition.on(s.state, Operator.IN, since(ShipmentState.PACKED)),
                s.packages,
                s.packing_list,
            ),
            When(
                Condition.on(s.state, Operator.IN, since(ShipmentState.SHIPPED)),
                s.bill_of_lading,
                s.arrives_at,
            ),
            When(
                Condition.on(s.state, Operator.IN, since(ShipmentState.CUSTOMS)),
                s.customs_declaration,
            ),
        ),
    )


class ResponseShipment(ResponseRecord):
    shipment: Shipment


class ResponseShipments(ResponsePaginatedQuery):
    shipments: list[Shipment]


class ResponseEditShipment(ResponseEdit):
    shipment: Shipment


class QueryGetShipment(Get[Shipment, ResponseShipment]):
    pass


class QueryShipments(Search[Shipment, ResponseShipments]):
    pass


class CommandEditShipment(Edit[Shipment, ResponseEditShipment]):
    pass


class CommandAdvanceShipment(DataTransferObject):
    shipment_id: EntityID[Shipment]


class ResponseAdvanceShipment(DataTransferObject):
    state: ShipmentState


class CommandStartUpload(DataTransferObject):
    shipment_id: EntityID[Shipment]
    field: str
    name: str


class ResponseStartUpload(DataTransferObject):
    upload_id: str
    key: str


class NotReadyYet(DomainError):
    pass


imports = UseFramework("imports", log_after_execution=False)
contexts = InMemoryContexts()
imports.store_context_in(contexts)
repository = MemoryRepository()
imports.add_dependency("repository", repository)
storage = ObjectStorage(InMemoryObjectStore(), "a-local-secret", contexts)
imports.add_dependency("storage", storage)


@imports.feature([QueryGetShipment, QueryShipments, CommandEditShipment])
@rest.resource("/shipments")
class ShipmentForms(EntityEdits[Shipment]):
    pass


NEEDS = {
    ShipmentState.INVOICED: ("invoice_number", "invoice"),
    ShipmentState.PACKED: ("packages", "packing_list"),
    ShipmentState.SHIPPED: ("bill_of_lading", "arrives_at"),
    ShipmentState.CUSTOMS: ("customs_declaration",),
}


@imports.feature(CommandAdvanceShipment)
@rest.post("/shipments/{shipment_id}/advance")
class AdvanceShipment(Feature):
    repository: MemoryRepository

    def execute(self, dto: CommandAdvanceShipment) -> ResponseAdvanceShipment:
        shipment = self.repository.get(Shipment, dto.shipment_id)
        ahead = WAY[WAY.index(shipment.state) + 1]
        missing = [name for name in NEEDS.get(ahead, ()) if getattr(shipment, name) in (None, "")]
        if missing:
            raise NotReadyYet(f"{shipment.code} cannot reach {ahead}: {', '.join(missing)}")
        shipment.state = ahead
        self.repository.save(shipment)
        return ResponseAdvanceShipment(state=ahead)


@imports.feature(CommandStartUpload)
@rest.post("/shipments/{shipment_id}/uploads")
class StartUpload(Feature):
    storage: ObjectStorage

    def execute(self, dto: CommandStartUpload) -> ResponseStartUpload:
        ticket = self.storage.publish(
            f"imports/{dto.shipment_id}/{dto.field}.pdf",
            Access.WRITE,
            timedelta(minutes=5),
            max_uses=1,
            metadata={"filename": dto.name},
            types=[FileType.PDF],
            max_bytes=5 * 1024 * 1024,
        )
        return ResponseStartUpload(upload_id=ticket.id, key=ticket.key)


def pdf(name: str) -> StoredFile:
    return StoredFile(
        key=f"imports/{name}", name=name, content_type="application/pdf", size=184_000
    )


SUPPLIERS = [
    ("Shenzhen Lighting", "China"),
    ("Andes Textil", "Perú"),
    ("Nordic Tools", "Suecia"),
    ("Paraná Motores", "Brasil"),
]
STANDING = [0, 0, 1, 1, 1, 1, 2, 2, 4, 5, None]


def seed() -> None:
    for i, at in enumerate(STANDING):
        code = f"IMP-{i + 1:03d}"
        supplier, country = SUPPLIERS[i % 4]
        reached = -1 if at is None else at
        repository.save(
            Shipment(
                id=f"0190000000007000800000000000{i + 1:04x}",
                code=code,
                supplier=supplier,
                country=country,
                value=Decimal(18_500 + i * 4_350),
                state=ShipmentState.CANCELLED if at is None else WAY[at],
                invoice_number=f"CI-{2040 + i}" if reached >= 1 else "",
                invoice=pdf(f"factura-{code}.pdf") if reached >= 1 else None,
                packages=12 + i if reached >= 2 or i == 5 else None,
                packing_list=pdf(f"packing-{code}.pdf") if reached >= 2 or i == 5 else None,
                bill_of_lading=f"BL-77{i}" if reached >= 3 else "",
                arrives_at=date(2027, 1, 18) if reached >= 3 else None,
                customs_declaration=pdf(f"dim-{code}.pdf") if reached >= 4 else None,
            )
        )


seed()
gateway = FastApiGateway([imports])
app = gateway.app(files=storage)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["*"],
)
asked: list[str] = []


@app.middleware("http")
async def _count(request, call_next):
    """Every reading, for `/_asked`: how many questions a screen cost."""
    if request.method == "GET" and "openapi" not in request.url.path:
        asked.append(str(request.url.query))
    return await call_next(request)


@app.post("/_reset")
def _reset() -> dict[str, int]:
    """Every run starts from the same eleven imports."""
    for one in list(repository.fetch_all(Shipment)):
        repository.remove(one)
    seed()
    asked.clear()
    return {"shipments": len(list(repository.fetch_all(Shipment)))}


@app.get("/_asked")
def _asked() -> list[str]:
    return asked
