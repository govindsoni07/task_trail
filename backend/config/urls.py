from django.contrib import admin
from django.http import JsonResponse
from django.urls import include,path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/health/", lambda r: JsonResponse({"status": "ok"})),
    path("api/", include("accounts.urls")),
    path("api/", include("tasks.urls")),
    path("api/", include("proofs.urls")),
    path("api/", include("reviews.urls")),
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path("api/docs/", SpectacularSwaggerView.as_view(url_name="schema")),
]